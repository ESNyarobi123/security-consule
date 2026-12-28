import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import {
  PrismaService,
  AuthUser,
  assertSiteAccess,
  siteScopeWhere,
} from '@pssms/shared';
import { AuditService } from '@pssms/audit';
import {
  CreateSitePostDto,
  SitePostResponseDto,
  UpdateSitePostDto,
} from '../presentation/dto/enterprise.dto';

@Injectable()
export class SitePostsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
  ) {}

  async create(
    dto: CreateSitePostDto,
    user: AuthUser,
  ): Promise<SitePostResponseDto> {
    const site = await this.prisma.site.findFirst({
      where: { id: dto.siteId, organizationId: user.organizationId },
    });
    if (!site) throw new NotFoundException('Site not found');
    assertSiteAccess(user, dto.siteId);

    const code = dto.code.trim();
    const name = dto.name.trim();
    if (!code || !name) {
      throw new BadRequestException('Post code and name are required');
    }

    const exists = await this.prisma.sitePost.findFirst({
      where: {
        organizationId: user.organizationId,
        siteId: dto.siteId,
        code,
      },
    });
    if (exists) {
      throw new ConflictException('Post code already exists for site');
    }

    const post = await this.prisma.sitePost.create({
      data: {
        organizationId: user.organizationId,
        siteId: dto.siteId,
        code,
        name,
        description: dto.description?.trim() || null,
        createdBy: user.id,
      },
    });

    await this.audit.record({
      organizationId: user.organizationId,
      actorId: user.id,
      action: 'site-post.created',
      resourceType: 'SitePost',
      resourceId: post.id,
      after: post,
    });

    return this.toDto(post, {
      siteCode: site.code,
      siteName: site.name,
    });
  }

  async list(
    organizationId: string,
    user: AuthUser,
    siteId?: string,
    active?: boolean,
  ): Promise<SitePostResponseDto[]> {
    const rows = await this.prisma.sitePost.findMany({
      where: {
        organizationId,
        ...(typeof active === 'boolean' ? { isActive: active } : {}),
        ...siteScopeWhere(user, siteId),
      },
      orderBy: [{ siteId: 'asc' }, { code: 'asc' }, { name: 'asc' }],
    });

    const siteIds = [...new Set(rows.map((p) => p.siteId))];
    const sites =
      siteIds.length === 0
        ? []
        : await this.prisma.site.findMany({
            where: { organizationId, id: { in: siteIds } },
            select: { id: true, code: true, name: true },
          });
    const siteMap = new Map(sites.map((s) => [s.id, s]));

    return rows.map((p) => {
      const site = siteMap.get(p.siteId);
      return this.toDto(p, {
        siteCode: site?.code ?? null,
        siteName: site?.name ?? null,
      });
    });
  }

  async update(
    id: string,
    dto: UpdateSitePostDto,
    user: AuthUser,
  ): Promise<SitePostResponseDto> {
    const post = await this.prisma.sitePost.findFirst({
      where: { id, organizationId: user.organizationId },
    });
    if (!post) throw new NotFoundException('Site post not found');
    assertSiteAccess(user, post.siteId);

    if (
      dto.code === undefined &&
      dto.name === undefined &&
      dto.description === undefined &&
      dto.isActive === undefined
    ) {
      throw new BadRequestException('No post fields to update');
    }

    if (dto.code !== undefined) {
      const code = dto.code.trim();
      if (!code) throw new BadRequestException('Post code is required');
      if (code !== post.code) {
        const clash = await this.prisma.sitePost.findFirst({
          where: {
            organizationId: user.organizationId,
            siteId: post.siteId,
            code,
            id: { not: id },
          },
          select: { id: true },
        });
        if (clash) {
          throw new ConflictException('Post code already exists for site');
        }
      }
    }

    if (dto.name !== undefined && !dto.name.trim()) {
      throw new BadRequestException('Post name is required');
    }

    const updated = await this.prisma.sitePost.update({
      where: { id },
      data: {
        ...(dto.code !== undefined ? { code: dto.code.trim() } : {}),
        ...(dto.name !== undefined ? { name: dto.name.trim() } : {}),
        ...(dto.description !== undefined
          ? { description: dto.description?.trim() || null }
          : {}),
        ...(dto.isActive !== undefined ? { isActive: dto.isActive } : {}),
      },
    });

    await this.audit.record({
      organizationId: user.organizationId,
      actorId: user.id,
      action: 'site-post.updated',
      resourceType: 'SitePost',
      resourceId: id,
      before: post,
      after: updated,
    });

    const site = await this.prisma.site.findFirst({
      where: { id: updated.siteId, organizationId: user.organizationId },
      select: { code: true, name: true },
    });

    return this.toDto(updated, {
      siteCode: site?.code ?? null,
      siteName: site?.name ?? null,
    });
  }

  async remove(
    id: string,
    user: AuthUser,
  ): Promise<{ deleted: true; id: string }> {
    const post = await this.prisma.sitePost.findFirst({
      where: { id, organizationId: user.organizationId },
    });
    if (!post) throw new NotFoundException('Site post not found');
    assertSiteAccess(user, post.siteId);

    // Detach deployments so no guard remains assigned to a deleted post.
    await this.prisma.$transaction([
      this.prisma.guardDeployment.updateMany({
        where: { organizationId: user.organizationId, postId: id },
        data: { postId: null },
      }),
      this.prisma.sitePost.delete({ where: { id } }),
    ]);

    await this.audit.record({
      organizationId: user.organizationId,
      actorId: user.id,
      action: 'site-post.deleted',
      resourceType: 'SitePost',
      resourceId: id,
      before: post,
    });

    return { deleted: true, id };
  }

  private toDto(
    p: {
      id: string;
      organizationId: string;
      siteId: string;
      code: string;
      name: string;
      description: string | null;
      isActive: boolean;
      createdAt: Date;
      updatedAt: Date;
    },
    enrich?: { siteCode?: string | null; siteName?: string | null },
  ): SitePostResponseDto {
    return {
      id: p.id,
      organizationId: p.organizationId,
      siteId: p.siteId,
      siteCode: enrich?.siteCode ?? null,
      siteName: enrich?.siteName ?? null,
      code: p.code,
      name: p.name,
      description: p.description,
      isActive: p.isActive,
      createdAt: p.createdAt,
      updatedAt: p.updatedAt,
    };
  }
}
