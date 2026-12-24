import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import {
  PrismaService,
  AuthUser,
  ORG_WIDE_SITE_VIEW_ROLES,
  assertBranchAccess,
  assertSiteAccess,
  resolveSiteIdFilter,
} from '@pssms/shared';
import { AuditService } from '@pssms/audit';
import {
  CreateSiteDto,
  SiteResponseDto,
  UpdateSiteDto,
  UpdateSiteGeofenceDto,
} from '../presentation/dto/enterprise.dto';

type SiteRow = {
  id: string;
  organizationId: string;
  branchId: string;
  customerId: string | null;
  code: string;
  name: string;
  address: string | null;
  latitude: number | null;
  longitude: number | null;
  geofenceRadiusM: number;
  isActive: boolean;
};

/** LINDO — a pin needs both coordinates, never just one. */
function assertPinPair(
  latitude: number | null | undefined,
  longitude: number | null | undefined,
  fallback: { latitude: number | null; longitude: number | null },
): { latitude: number | null; longitude: number | null } {
  const lat = latitude === undefined ? fallback.latitude : latitude;
  const lon = longitude === undefined ? fallback.longitude : longitude;
  if ((lat == null) !== (lon == null)) {
    throw new BadRequestException({
      error: 'SITE_PIN_INCOMPLETE',
      message: 'Provide both latitude and longitude, or clear both',
    });
  }
  return { latitude: lat, longitude: lon };
}

/**
 * Supervisor multi-site spec — a FIELD role actor: site-allowlisted
 * (resolveSiteIdFilter non-null), no org-wide role, no BRANCH_MANAGER role,
 * and without the enterprise.manage permission. §35.23 — BOM and org-wide
 * roles keep full site management.
 */
function isFieldScopedActor(user: AuthUser): boolean {
  if (user.permissions.includes('enterprise.manage')) return false;
  if (
    user.roles.some(
      (r) => ORG_WIDE_SITE_VIEW_ROLES.has(r) || r === 'BRANCH_MANAGER',
    )
  ) {
    return false;
  }
  return resolveSiteIdFilter(user) !== null;
}

/** Fields a field-role actor may not touch on a site PATCH. */
function assertGeofenceOnlyBody(dto: UpdateSiteDto): void {
  const denied = [
    ...(dto.code !== undefined ? ['code'] : []),
    ...(dto.name !== undefined ? ['name'] : []),
    ...(dto.customerId !== undefined ? ['customerId'] : []),
    ...(dto.address !== undefined ? ['address'] : []),
    ...(dto.isActive !== undefined ? ['isActive'] : []),
  ];
  if (denied.length > 0) {
    throw new ForbiddenException({
      error: 'FIELD_ROLE_SITE_FIELDS_DENIED',
      message:
        'FIELD_ROLE_SITE_FIELDS_DENIED: supervisors may only update the geofence (latitude, longitude, geofenceRadiusM)',
      fields: denied,
    });
  }
}

@Injectable()
export class SitesService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
  ) {}

  private toDto(site: SiteRow): SiteResponseDto {
    return {
      id: site.id,
      organizationId: site.organizationId,
      branchId: site.branchId,
      customerId: site.customerId,
      code: site.code,
      name: site.name,
      address: site.address,
      latitude: site.latitude,
      longitude: site.longitude,
      geofenceRadiusM: site.geofenceRadiusM,
      isActive: site.isActive,
    };
  }

  async create(dto: CreateSiteDto, user: AuthUser): Promise<SiteResponseDto> {
    const branch = await this.prisma.branch.findFirst({
      where: { id: dto.branchId, organizationId: user.organizationId },
    });
    if (!branch) throw new NotFoundException('Branch not found');
    if (!branch.isActive) {
      throw new BadRequestException({
        error: 'BRANCH_INACTIVE',
        message: 'Cannot create a site on a deactivated branch',
      });
    }
    assertBranchAccess(user, dto.branchId);

    if (dto.customerId) {
      const customer = await this.prisma.customer.findFirst({
        where: {
          id: dto.customerId,
          organizationId: user.organizationId,
        },
      });
      if (!customer) throw new NotFoundException('Customer not found');
    }

    const exists = await this.prisma.site.findFirst({
      where: { organizationId: user.organizationId, code: dto.code },
    });
    if (exists) throw new ConflictException('Site code already exists');

    const pin = assertPinPair(dto.latitude, dto.longitude, {
      latitude: null,
      longitude: null,
    });

    const site = await this.prisma.site.create({
      data: {
        code: dto.code,
        name: dto.name,
        branchId: dto.branchId,
        customerId: dto.customerId,
        address: dto.address,
        latitude: pin.latitude,
        longitude: pin.longitude,
        ...(dto.geofenceRadiusM !== undefined
          ? { geofenceRadiusM: dto.geofenceRadiusM }
          : {}),
        organizationId: user.organizationId,
        createdBy: user.id,
      },
    });

    await this.audit.record({
      organizationId: user.organizationId,
      actorId: user.id,
      action: 'site.created',
      resourceType: 'Site',
      resourceId: site.id,
      after: site,
    });

    return this.toDto(site);
  }

  /**
   * Link a site that has no customer yet. Sites created from Branch → Sites
   * otherwise stay unassigned and are invisible on the customer drawer.
   */
  async linkToCustomer(
    siteId: string,
    customerId: string,
    user: AuthUser,
  ): Promise<SiteResponseDto> {
    const site = await this.prisma.site.findFirst({
      where: { id: siteId, organizationId: user.organizationId },
    });
    if (!site) throw new NotFoundException('Site not found');

    assertSiteAccess(user, site.id);
    assertBranchAccess(user, site.branchId);

    const customer = await this.prisma.customer.findFirst({
      where: { id: customerId, organizationId: user.organizationId },
    });
    if (!customer) throw new NotFoundException('Customer not found');

    if (site.customerId === customerId) return this.toDto(site);
    if (site.customerId) {
      throw new ConflictException({
        error: 'SITE_ALREADY_LINKED',
        message: 'This site is already linked to another customer',
      });
    }

    const linked = await this.prisma.site.update({
      where: { id: site.id },
      data: { customerId },
    });

    await this.audit.record({
      organizationId: user.organizationId,
      actorId: user.id,
      action: 'site.linked',
      resourceType: 'Site',
      resourceId: linked.id,
      before: site,
      after: linked,
    });

    return this.toDto(linked);
  }

  /**
   * Module 6-F — update name/address/isActive.
   * When `requiredCustomerId` is set, site must belong to that customer (CRM wrapper).
   */
  async update(
    siteId: string,
    dto: UpdateSiteDto,
    user: AuthUser,
    opts?: { requiredCustomerId?: string },
  ): Promise<SiteResponseDto> {
    const existing = await this.prisma.site.findFirst({
      where: { id: siteId, organizationId: user.organizationId },
    });
    if (!existing) throw new NotFoundException('Site not found');

    if (
      opts?.requiredCustomerId &&
      existing.customerId !== opts.requiredCustomerId
    ) {
      throw new NotFoundException('Site not found for this customer');
    }

    assertSiteAccess(user, existing.id);

    // Supervisor multi-site spec — field-role write guard. Field roles may
    // move the LINDO geofence only; the branch ACL is skipped for them (their
    // access is the site allowlist itself — site-only supervisors hold no
    // UserBranchAccess rows). BOM / org-wide / enterprise.manage keep the
    // full update with both ACLs.
    if (isFieldScopedActor(user)) {
      assertGeofenceOnlyBody(dto);
    } else {
      assertBranchAccess(user, existing.branchId);
    }

    if (dto.code !== undefined) {
      const code = dto.code.trim();
      if (code.length < 2) {
        throw new BadRequestException({
          error: 'INVALID_SITE_CODE',
          message: 'Site code must be at least 2 characters',
        });
      }
      if (code !== existing.code) {
        const clash = await this.prisma.site.findFirst({
          where: {
            organizationId: user.organizationId,
            code,
            id: { not: existing.id },
          },
          select: { id: true },
        });
        if (clash) {
          throw new ConflictException({
            error: 'SITE_CODE_IN_USE',
            message: 'Site code already exists',
          });
        }
      }
    }

    let customerId: string | null | undefined;
    if (dto.customerId !== undefined) {
      customerId = dto.customerId?.trim() || null;
      if (customerId) {
        const customer = await this.prisma.customer.findFirst({
          where: { id: customerId, organizationId: user.organizationId },
          select: { id: true },
        });
        if (!customer) throw new NotFoundException('Customer not found');
      }
    }

    const name =
      dto.name !== undefined
        ? dto.name.trim()
        : undefined;
    if (name !== undefined && name.length < 2) {
      throw new BadRequestException({
        error: 'INVALID_SITE_NAME',
        message: 'Site name must be at least 2 characters',
      });
    }

    const address =
      dto.address === undefined
        ? undefined
        : dto.address === null || !String(dto.address).trim()
          ? null
          : String(dto.address).trim();

    const pinChanged =
      dto.latitude !== undefined || dto.longitude !== undefined;
    const pin = pinChanged
      ? assertPinPair(dto.latitude, dto.longitude, {
          latitude: existing.latitude,
          longitude: existing.longitude,
        })
      : null;

    const site = await this.prisma.site.update({
      where: { id: existing.id },
      data: {
        ...(dto.code !== undefined ? { code: dto.code.trim() } : {}),
        ...(name !== undefined ? { name } : {}),
        ...(customerId !== undefined ? { customerId } : {}),
        ...(address !== undefined ? { address } : {}),
        ...(dto.isActive !== undefined ? { isActive: dto.isActive } : {}),
        ...(pin ? { latitude: pin.latitude, longitude: pin.longitude } : {}),
        ...(dto.geofenceRadiusM !== undefined
          ? { geofenceRadiusM: dto.geofenceRadiusM }
          : {}),
      },
    });

    await this.audit.record({
      organizationId: user.organizationId,
      actorId: user.id,
      action: 'site.updated',
      resourceType: 'Site',
      resourceId: site.id,
      before: existing,
      after: site,
    });

    return this.toDto(site);
  }

  /**
   * Supervisor multi-site spec — narrow geofence-only PATCH path. Same site
   * ACL (assertSiteAccess); site identity/ownership fields are unreachable
   * here, and the branch ACL is not consulted: field roles gate on the site
   * allowlist itself.
   */
  async updateGeofence(
    siteId: string,
    dto: UpdateSiteGeofenceDto,
    user: AuthUser,
  ): Promise<SiteResponseDto> {
    const existing = await this.prisma.site.findFirst({
      where: { id: siteId, organizationId: user.organizationId },
    });
    if (!existing) throw new NotFoundException('Site not found');
    assertSiteAccess(user, existing.id);

    const site = await this.prisma.site.update({
      where: { id: existing.id },
      data: {
        latitude: dto.latitude,
        longitude: dto.longitude,
        ...(dto.geofenceRadiusM !== undefined
          ? { geofenceRadiusM: dto.geofenceRadiusM }
          : {}),
      },
    });

    await this.audit.record({
      organizationId: user.organizationId,
      actorId: user.id,
      action: 'site.geofence-updated',
      resourceType: 'Site',
      resourceId: site.id,
      before: existing,
      after: site,
    });

    return this.toDto(site);
  }

  async remove(
    siteId: string,
    user: AuthUser,
    opts?: { requiredCustomerId?: string },
  ): Promise<{ deleted: true; id: string }> {
    const existing = await this.prisma.site.findFirst({
      where: { id: siteId, organizationId: user.organizationId },
    });
    if (!existing) throw new NotFoundException('Site not found');
    if (
      opts?.requiredCustomerId &&
      existing.customerId !== opts.requiredCustomerId
    ) {
      throw new NotFoundException('Site not found for this customer');
    }
    assertSiteAccess(user, existing.id);
    assertBranchAccess(user, existing.branchId);

    const [
      deployments,
      shifts,
      attendances,
      supervisorVisits,
      contractSites,
      occurrences,
      incidents,
    ] = await Promise.all([
      this.prisma.guardDeployment.count({ where: { siteId } }),
      this.prisma.shift.count({ where: { siteId } }),
      this.prisma.guardAttendance.count({ where: { siteId } }),
      this.prisma.supervisorAttendance.count({ where: { siteId } }),
      this.prisma.contractSite.count({ where: { siteId } }),
      this.prisma.occurrenceEntry.count({ where: { siteId } }),
      this.prisma.incident.count({ where: { siteId } }),
    ]);
    if (
      deployments +
        shifts +
        attendances +
        supervisorVisits +
        contractSites +
        occurrences +
        incidents >
      0
    ) {
      throw new ConflictException({
        error: 'SITE_IN_USE',
        message: `Site has operational history (${deployments} deployment(s), ${shifts} shift(s), ${attendances} attendance(s), ${supervisorVisits} supervisor visit(s), ${contractSites} contract link(s), ${occurrences} OB entr(ies), ${incidents} incident(s)). Deactivate the site instead.`,
      });
    }

    await this.prisma.$transaction(async (tx) => {
      await tx.gate.deleteMany({ where: { siteId } });
      await tx.site.delete({ where: { id: siteId } });
    });

    await this.audit.record({
      organizationId: user.organizationId,
      actorId: user.id,
      action: 'site.deleted',
      resourceType: 'Site',
      resourceId: siteId,
      before: existing,
    });

    return { deleted: true, id: siteId };
  }

  async list(
    organizationId: string,
    user?: AuthUser,
  ): Promise<SiteResponseDto[]> {
    const siteFilter = user ? resolveSiteIdFilter(user) : null;
    const rows = await this.prisma.site.findMany({
      where: {
        organizationId,
        ...(siteFilter !== null ? { id: { in: siteFilter } } : {}),
      },
      orderBy: { name: 'asc' },
    });
    return rows.map((s) => this.toDto(s));
  }
}
