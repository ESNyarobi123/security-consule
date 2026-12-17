import { BadRequestException, Injectable } from '@nestjs/common';
import { PrismaService, AuthUser } from '@pssms/shared';
import { AuditService } from '@pssms/audit';
import {
  OrganizationResponseDto,
  UpdateOrganizationDto,
} from '../presentation/dto/enterprise.dto';

@Injectable()
export class OrganizationService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
  ) {}

  async getMine(user: AuthUser): Promise<OrganizationResponseDto> {
    const org = await this.prisma.organization.findUniqueOrThrow({
      where: { id: user.organizationId },
    });
    return {
      id: org.id,
      name: org.name,
      code: org.code,
      tin: org.tin,
      isActive: org.isActive,
    };
  }

  async update(
    dto: UpdateOrganizationDto,
    user: AuthUser,
  ): Promise<OrganizationResponseDto> {
    const existing = await this.prisma.organization.findUniqueOrThrow({
      where: { id: user.organizationId },
    });

    if (dto.name !== undefined && dto.name.trim().length === 0) {
      throw new BadRequestException({
        error: 'NAME_REQUIRED',
        message: 'Organization name cannot be empty',
      });
    }

    const org = await this.prisma.organization.update({
      where: { id: user.organizationId },
      data: {
        ...(dto.name !== undefined ? { name: dto.name.trim() } : {}),
        ...(dto.tin !== undefined ? { tin: dto.tin.trim() || null } : {}),
        ...(dto.phone !== undefined ? { phone: dto.phone.trim() || null } : {}),
        ...(dto.email !== undefined ? { email: dto.email.trim() || null } : {}),
        ...(dto.address !== undefined
          ? { address: dto.address.trim() || null }
          : {}),
      },
    });

    await this.audit.record({
      organizationId: user.organizationId,
      actorId: user.id,
      action: 'organization.updated',
      resourceType: 'Organization',
      resourceId: org.id,
      before: {
        name: existing.name,
        tin: existing.tin,
        phone: existing.phone,
        email: existing.email,
        address: existing.address,
      },
      after: {
        name: org.name,
        tin: org.tin,
        phone: org.phone,
        email: org.email,
        address: org.address,
      },
    });

    return {
      id: org.id,
      name: org.name,
      code: org.code,
      tin: org.tin,
      isActive: org.isActive,
    };
  }
}
