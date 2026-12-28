import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import {
  ContractStatus,
  DeploymentStatus,
  GuardStatus,
  Prisma,
} from '@prisma/client';
import {
  PrismaService,
  AuthUser,
  assertSiteAccess,
  siteScopeWhere,
} from '@pssms/shared';
import { AuditService } from '@pssms/audit';
import {
  CreateDeploymentDto,
  DeploymentResponseDto,
  UpdateDeploymentDto,
} from '../presentation/dto/operations.dto';

const DEPLOYABLE_STATUSES: GuardStatus[] = [
  GuardStatus.ACTIVE,
  GuardStatus.AVAILABLE,
];

/** Same billable set as invoices (finance). */
const BILLABLE_CONTRACT_STATUSES: ContractStatus[] = [
  ContractStatus.APPROVED,
  ContractStatus.ACTIVE,
  ContractStatus.EXPIRING,
];

type DbClient = Prisma.TransactionClient | PrismaService;

type DeploymentRow = {
  id: string;
  organizationId: string;
  guardId: string;
  siteId: string;
  postId?: string | null;
  contractId?: string | null;
  status: string;
  startDate: Date;
  endDate?: Date | null;
};

type ContractEnrichment = {
  contractNumber: string;
  customerId: string;
};

type PostEnrichment = {
  code: string;
  name: string;
};

@Injectable()
export class DeploymentsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
  ) {}

  async create(
    dto: CreateDeploymentDto,
    user: AuthUser,
  ): Promise<DeploymentResponseDto> {
    const guard = await this.prisma.guardProfile.findFirst({
      where: { id: dto.guardId, organizationId: user.organizationId },
    });
    if (!guard) throw new NotFoundException('Guard not found in organization');
    if (!DEPLOYABLE_STATUSES.includes(guard.status)) {
      throw new BadRequestException(
        `Guard status ${guard.status} is not deployment-eligible`,
      );
    }
    if (guard.deploymentEligible === false) {
      throw new BadRequestException(
        'Guard is not marked deployment-eligible (Guards console → Make deployable)',
      );
    }

    const site = await this.prisma.site.findFirst({
      where: { id: dto.siteId, organizationId: user.organizationId },
    });
    if (!site) throw new NotFoundException('Site not found in organization');
    assertSiteAccess(user, dto.siteId);

    if (!dto.contractId?.trim()) {
      throw new BadRequestException('contractId is required');
    }

    const contract = await this.prisma.contract.findFirst({
      where: {
        id: dto.contractId,
        organizationId: user.organizationId,
      },
      select: {
        id: true,
        customerId: true,
        contractNumber: true,
        status: true,
      },
    });
    if (!contract) {
      throw new NotFoundException('Contract not found in organization');
    }
    if (!BILLABLE_CONTRACT_STATUSES.includes(contract.status)) {
      throw new BadRequestException(
        `Contract ${contract.contractNumber} must be APPROVED, ACTIVE, or EXPIRING to deploy (now ${contract.status})`,
      );
    }

    const boundSiteCount = await this.prisma.contractSite.count({
      where: {
        organizationId: user.organizationId,
        contractId: contract.id,
      },
    });
    if (boundSiteCount === 0) {
      throw new BadRequestException(
        'Contract has no sites; bind sites first',
      );
    }

    const siteLink = await this.prisma.contractSite.findFirst({
      where: {
        organizationId: user.organizationId,
        contractId: contract.id,
        siteId: dto.siteId,
      },
    });
    if (!siteLink) {
      throw new BadRequestException(
        `Site is not covered by contract ${contract.contractNumber}; bind the site on the contract first`,
      );
    }

    const overlapping = await this.prisma.guardDeployment.findFirst({
      where: {
        organizationId: user.organizationId,
        guardId: dto.guardId,
        status: DeploymentStatus.ACTIVE,
      },
    });
    if (overlapping) {
      throw new ConflictException(
        'Guard already has an ACTIVE deployment; end it before creating another',
      );
    }

    const post = dto.postId
      ? await this.validateSitePost(
          dto.postId,
          dto.siteId,
          user.organizationId,
          true,
        )
      : null;

    const deployment = await this.prisma.guardDeployment.create({
      data: {
        organizationId: user.organizationId,
        guardId: dto.guardId,
        siteId: dto.siteId,
        postId: post?.id ?? null,
        contractId: contract.id,
        startDate: new Date(dto.startDate),
        endDate: dto.endDate ? new Date(dto.endDate) : undefined,
        status: DeploymentStatus.ACTIVE,
        createdBy: user.id,
      },
    });

    await this.prisma.guardProfile.update({
      where: { id: dto.guardId },
      data: { deploymentEligible: true },
    });

    await this.audit.record({
      organizationId: user.organizationId,
      actorId: user.id,
      action: 'deployment.created',
      resourceType: 'GuardDeployment',
      resourceId: deployment.id,
      after: {
        ...deployment,
        contractNumber: contract.contractNumber,
        customerId: contract.customerId,
      },
    });

    return this.toDto(
      deployment,
      {
        contractNumber: contract.contractNumber,
        customerId: contract.customerId,
      },
      post ? { code: post.code, name: post.name } : undefined,
    );
  }

  async update(
    id: string,
    dto: UpdateDeploymentDto,
    user: AuthUser,
  ): Promise<DeploymentResponseDto> {
    const existing = await this.prisma.guardDeployment.findFirst({
      where: { id, organizationId: user.organizationId },
    });
    if (!existing) throw new NotFoundException('Deployment not found');
    assertSiteAccess(user, existing.siteId);

    const guardId = dto.guardId ?? existing.guardId;
    if (dto.guardId) {
      const guard = await this.prisma.guardProfile.findFirst({
        where: { id: guardId, organizationId: user.organizationId },
      });
      if (!guard) throw new NotFoundException('Guard not found in organization');
      if (!DEPLOYABLE_STATUSES.includes(guard.status)) {
        throw new BadRequestException(
          `Guard status ${guard.status} is not deployment-eligible`,
        );
      }
      if (guard.deploymentEligible === false) {
        throw new BadRequestException(
          'Guard is not marked deployment-eligible (Guards console → Make deployable)',
        );
      }
      const overlapping = await this.prisma.guardDeployment.findFirst({
        where: {
          organizationId: user.organizationId,
          guardId,
          status: DeploymentStatus.ACTIVE,
          id: { not: id },
        },
      });
      if (overlapping) {
        throw new ConflictException(
          'Guard already has an ACTIVE deployment; end it before assigning another',
        );
      }
    }

    const siteId = dto.siteId ?? existing.siteId;
    if (dto.siteId) {
      const site = await this.prisma.site.findFirst({
        where: { id: siteId, organizationId: user.organizationId },
      });
      if (!site) throw new NotFoundException('Site not found in organization');
      assertSiteAccess(user, siteId);
    }

    const contractId = dto.contractId ?? existing.contractId;
    if (!contractId) {
      throw new BadRequestException('contractId is required');
    }
    if (dto.contractId || dto.siteId || !existing.contractId) {
      const found = await this.prisma.contract.findFirst({
        where: { id: contractId, organizationId: user.organizationId },
        select: {
          id: true,
          customerId: true,
          contractNumber: true,
          status: true,
        },
      });
      if (!found) throw new NotFoundException('Contract not found in organization');
      if (!BILLABLE_CONTRACT_STATUSES.includes(found.status)) {
        throw new BadRequestException(
          `Contract ${found.contractNumber} must be APPROVED, ACTIVE, or EXPIRING to deploy (now ${found.status})`,
        );
      }
      const boundSiteCount = await this.prisma.contractSite.count({
        where: { organizationId: user.organizationId, contractId: found.id },
      });
      if (boundSiteCount === 0) {
        throw new BadRequestException('Contract has no sites; bind sites first');
      }
      const siteLink = await this.prisma.contractSite.findFirst({
        where: {
          organizationId: user.organizationId,
          contractId: found.id,
          siteId,
        },
      });
      if (!siteLink) {
        throw new BadRequestException(
          `Site is not covered by contract ${found.contractNumber}; bind the site on the contract first`,
        );
      }
    }

    const startDate = dto.startDate
      ? new Date(dto.startDate)
      : existing.startDate;
    const endDate =
      dto.endDate !== undefined
        ? dto.endDate
          ? new Date(dto.endDate)
          : null
        : existing.endDate;
    if (endDate && endDate < startDate) {
      throw new BadRequestException('endDate must be on or after startDate');
    }

    // Site post must belong to the final site; changing site without choosing
    // a new post clears the old post so the assignment never crosses sites.
    let postId = existing.postId ?? null;
    if (dto.postId !== undefined) {
      postId = dto.postId || null;
    } else if (siteId !== existing.siteId) {
      postId = null;
    }
    if (postId && (dto.postId !== undefined || siteId !== existing.siteId)) {
      await this.validateSitePost(
        postId,
        siteId,
        user.organizationId,
        true,
      );
    }

    const updated = await this.prisma.guardDeployment.update({
      where: { id },
      data: {
        guardId,
        siteId,
        postId,
        contractId,
        startDate,
        ...(dto.endDate !== undefined ? { endDate } : {}),
      },
    });

    if (dto.guardId) {
      await this.prisma.guardProfile.updateMany({
        where: { id: guardId, organizationId: user.organizationId },
        data: { deploymentEligible: true },
      });
    }

    await this.audit.record({
      organizationId: user.organizationId,
      actorId: user.id,
      action: 'deployment.updated',
      resourceType: 'GuardDeployment',
      resourceId: id,
      before: existing,
      after: updated,
    });

    return this.enrichOne(updated);
  }

  async remove(
    id: string,
    user: AuthUser,
  ): Promise<{ deleted: true; id: string }> {
    const existing = await this.prisma.guardDeployment.findFirst({
      where: { id, organizationId: user.organizationId },
    });
    if (!existing) throw new NotFoundException('Deployment not found');
    assertSiteAccess(user, existing.siteId);
    await this.prisma.guardDeployment.delete({ where: { id } });
    await this.audit.record({
      organizationId: user.organizationId,
      actorId: user.id,
      action: 'deployment.deleted',
      resourceType: 'GuardDeployment',
      resourceId: id,
      before: existing,
    });
    return { deleted: true, id };
  }

  async end(
    id: string,
    user: AuthUser,
  ): Promise<DeploymentResponseDto> {
    const deployment = await this.prisma.guardDeployment.findFirst({
      where: { id, organizationId: user.organizationId },
    });
    if (!deployment) throw new NotFoundException('Deployment not found');
    assertSiteAccess(user, deployment.siteId);
    return this.endRow(deployment, user);
  }

  /**
   * End every ACTIVE deployment for a guard (EXIT / heal path).
   * Idempotent when none are ACTIVE. Module port for workforce — no cross-lib Prisma.
   * Pass `tx` so EXIT can keep terminate + end atomic.
   */
  async endAllActiveForGuard(
    guardId: string,
    user: AuthUser,
    meta?: { reason?: string; sourceMovementId?: string },
    tx?: Prisma.TransactionClient,
  ): Promise<{ endedIds: string[] }> {
    const db: DbClient = tx ?? this.prisma;
    const active = await db.guardDeployment.findMany({
      where: {
        organizationId: user.organizationId,
        guardId,
        status: DeploymentStatus.ACTIVE,
      },
    });
    const endedIds: string[] = [];
    for (const row of active) {
      const updated = await this.endRow(row, user, meta, db);
      endedIds.push(updated.id);
    }
    return { endedIds };
  }

  private async endRow(
    deployment: DeploymentRow,
    user: AuthUser,
    meta?: { reason?: string; sourceMovementId?: string },
    db: DbClient = this.prisma,
  ): Promise<DeploymentResponseDto> {
    if (deployment.status === DeploymentStatus.ENDED) {
      return this.enrichOne(deployment);
    }

    const today = new Date();
    today.setUTCHours(0, 0, 0, 0);

    const updated = await db.guardDeployment.update({
      where: { id: deployment.id },
      data: {
        status: DeploymentStatus.ENDED,
        endDate: deployment.endDate ?? today,
      },
    });

    await this.audit.record({
      organizationId: user.organizationId,
      actorId: user.id,
      action: 'deployment.ended',
      resourceType: 'GuardDeployment',
      resourceId: updated.id,
      before: deployment,
      after: {
        ...updated,
        ...(meta?.reason ? { reason: meta.reason } : {}),
        ...(meta?.sourceMovementId
          ? { sourceMovementId: meta.sourceMovementId }
          : {}),
      },
    });

    return this.enrichOne(updated);
  }

  async list(
    organizationId: string,
    user: AuthUser,
  ): Promise<DeploymentResponseDto[]> {
    const rows = await this.prisma.guardDeployment.findMany({
      where: { organizationId, ...siteScopeWhere(user) },
      orderBy: { startDate: 'desc' },
      take: 100,
    });
    return this.enrichMany(rows);
  }

  private async enrichOne(d: DeploymentRow): Promise<DeploymentResponseDto> {
    const [enriched] = await this.enrichMany([d]);
    return enriched!;
  }

  private async validateSitePost(
    postId: string,
    siteId: string,
    organizationId: string,
    requireActive: boolean,
  ) {
    const post = await this.prisma.sitePost.findFirst({
      where: { id: postId, organizationId },
      select: { id: true, siteId: true, code: true, name: true, isActive: true },
    });
    if (!post) throw new NotFoundException('Site post not found in organization');
    if (post.siteId !== siteId) {
      throw new BadRequestException(
        'Site post does not belong to the selected site',
      );
    }
    if (requireActive && !post.isActive) {
      throw new BadRequestException(
        `Site post ${post.code} is inactive; reactivate it before assigning`,
      );
    }
    return post;
  }

  private async enrichMany(
    rows: DeploymentRow[],
  ): Promise<DeploymentResponseDto[]> {
    const contractIds = [
      ...new Set(
        rows
          .map((r) => r.contractId)
          .filter((id): id is string => Boolean(id)),
      ),
    ];
    const postIds = [
      ...new Set(
        rows.map((r) => r.postId).filter((id): id is string => Boolean(id)),
      ),
    ];
    const [contracts, posts] = await Promise.all([
      contractIds.length > 0
        ? this.prisma.contract.findMany({
            where: { id: { in: contractIds } },
            select: { id: true, contractNumber: true, customerId: true },
          })
        : Promise.resolve([]),
      postIds.length > 0
        ? this.prisma.sitePost.findMany({
            where: { id: { in: postIds } },
            select: { id: true, code: true, name: true },
          })
        : Promise.resolve([]),
    ]);
    const enrichById = new Map<string, ContractEnrichment>();
    for (const c of contracts) {
      enrichById.set(c.id, {
        contractNumber: c.contractNumber,
        customerId: c.customerId,
      });
    }
    const postById = new Map<string, PostEnrichment>();
    for (const p of posts) {
      postById.set(p.id, { code: p.code, name: p.name });
    }
    return rows.map((d) =>
      this.toDto(
        d,
        d.contractId ? enrichById.get(d.contractId) : undefined,
        d.postId ? postById.get(d.postId) : undefined,
      ),
    );
  }

  private toDto(
    d: DeploymentRow,
    enrich?: ContractEnrichment,
    post?: PostEnrichment,
  ): DeploymentResponseDto {
    return {
      id: d.id,
      guardId: d.guardId,
      siteId: d.siteId,
      postId: d.postId ?? null,
      postCode: post?.code ?? null,
      postName: post?.name ?? null,
      contractId: d.contractId ?? null,
      contractNumber: enrich?.contractNumber ?? null,
      customerId: enrich?.customerId ?? null,
      status: d.status,
      startDate: d.startDate,
      endDate: d.endDate ?? null,
    };
  }
}
