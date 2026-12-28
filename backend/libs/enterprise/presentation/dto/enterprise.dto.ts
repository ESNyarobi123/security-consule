import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  IsBoolean,
  IsIn,
  IsInt,
  IsNumber,
  IsOptional,
  IsString,
  Max,
  Min,
  MinLength,
} from 'class-validator';

const GATE_TYPES = ['PEDESTRIAN', 'VEHICLE', 'MIXED'] as const;

export class CreateBranchDto {
  @ApiProperty({ example: 'DSM-HQ' })
  @IsString()
  @MinLength(2)
  code!: string;

  @ApiProperty({ example: 'Dar es Salaam HQ' })
  @IsString()
  name!: string;

  @ApiPropertyOptional({ example: 'Dar es Salaam' })
  @IsOptional()
  @IsString()
  region?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  phone?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  address?: string;
}

export class UpdateBranchDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MinLength(2)
  code?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  name?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  region?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  phone?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  address?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  isActive?: boolean;
}

export class BranchResponseDto {
  @ApiProperty() id!: string;
  @ApiProperty() organizationId!: string;
  @ApiProperty() code!: string;
  @ApiProperty() name!: string;
  @ApiPropertyOptional() region?: string | null;
  @ApiProperty() isActive!: boolean;
  @ApiProperty() createdAt!: Date;
}

export class CreateDepartmentDto {
  @ApiProperty({ example: 'OPS' })
  @IsString()
  code!: string;

  @ApiProperty({ example: 'Operations' })
  @IsString()
  name!: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  branchId?: string;
}

export class UpdateDepartmentDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  code?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  name?: string;

  @ApiPropertyOptional({ nullable: true })
  @IsOptional()
  @IsString()
  branchId?: string | null;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  isActive?: boolean;
}

export class DepartmentResponseDto {
  @ApiProperty() id!: string;
  @ApiProperty() organizationId!: string;
  @ApiPropertyOptional() branchId?: string | null;
  @ApiProperty() code!: string;
  @ApiProperty() name!: string;
  @ApiProperty() isActive!: boolean;
}

export class CreateSiteDto {
  @ApiProperty()
  @IsString()
  branchId!: string;

  @ApiProperty({ example: 'SITE-001' })
  @IsString()
  code!: string;

  @ApiProperty({ example: 'Customer Warehouse A' })
  @IsString()
  name!: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  customerId?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  address?: string;

  // LINDO — site pin and the radius of its protected area.
  @ApiPropertyOptional({ description: 'Site latitude (-90..90)' })
  @IsOptional()
  @IsNumber()
  @Min(-90)
  @Max(90)
  latitude?: number;

  @ApiPropertyOptional({ description: 'Site longitude (-180..180)' })
  @IsOptional()
  @IsNumber()
  @Min(-180)
  @Max(180)
  longitude?: number;

  @ApiPropertyOptional({ description: 'Geofence radius in metres (30..5000)' })
  @IsOptional()
  @IsInt()
  @Min(30)
  @Max(5000)
  geofenceRadiusM?: number;
}

export class UpdateSiteDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  code?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  name?: string;

  @ApiPropertyOptional({
    description: 'Pass empty string or null to clear',
    nullable: true,
  })
  @IsOptional()
  @IsString()
  customerId?: string | null;

  @ApiPropertyOptional({
    description: 'Pass empty string or null to clear',
    nullable: true,
  })
  @IsOptional()
  @IsString()
  address?: string | null;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  isActive?: boolean;

  // LINDO — pass null to clear the pin; the radius is independent.
  @ApiPropertyOptional({ description: 'Site latitude (-90..90)', nullable: true })
  @IsOptional()
  @IsNumber()
  @Min(-90)
  @Max(90)
  latitude?: number | null;

  @ApiPropertyOptional({ description: 'Site longitude (-180..180)', nullable: true })
  @IsOptional()
  @IsNumber()
  @Min(-180)
  @Max(180)
  longitude?: number | null;

  @ApiPropertyOptional({ description: 'Geofence radius in metres (30..5000)' })
  @IsOptional()
  @IsInt()
  @Min(30)
  @Max(5000)
  geofenceRadiusM?: number;
}

/**
 * Supervisor multi-site spec — narrow geofence-only PATCH body
 * (PATCH /enterprise/sites/:id/geofence). The pin is required as a pair;
 * the radius is optional and keeps the current value when omitted.
 * Ranges mirror UpdateSiteDto validation.
 */
export class UpdateSiteGeofenceDto {
  @ApiProperty({ description: 'Site latitude (-90..90)' })
  @IsNumber()
  @Min(-90)
  @Max(90)
  latitude!: number;

  @ApiProperty({ description: 'Site longitude (-180..180)' })
  @IsNumber()
  @Min(-180)
  @Max(180)
  longitude!: number;

  @ApiPropertyOptional({
    description:
      'Geofence radius in metres (30..5000); keeps the current radius when omitted',
  })
  @IsOptional()
  @IsInt()
  @Min(30)
  @Max(5000)
  geofenceRadiusM?: number;
}

export class SiteResponseDto {
  @ApiProperty() id!: string;
  @ApiProperty() organizationId!: string;
  @ApiProperty() branchId!: string;
  @ApiPropertyOptional() customerId?: string | null;
  @ApiProperty() code!: string;
  @ApiProperty() name!: string;
  @ApiPropertyOptional() address?: string | null;
  @ApiPropertyOptional() latitude?: number | null;
  @ApiPropertyOptional() longitude?: number | null;
  @ApiProperty() geofenceRadiusM!: number;
  @ApiProperty() isActive!: boolean;
}

export class OrganizationResponseDto {
  @ApiProperty() id!: string;
  @ApiProperty() name!: string;
  @ApiProperty() code!: string;
  @ApiPropertyOptional() tin?: string | null;
  @ApiProperty() isActive!: boolean;
}

export class UpdateOrganizationDto {
  @ApiPropertyOptional({ example: 'HIGHLINK Security Services Ltd' })
  @IsOptional()
  @IsString()
  name?: string;

  @ApiPropertyOptional({ example: '123-456-789' })
  @IsOptional()
  @IsString()
  tin?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  phone?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  email?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  address?: string;
}

export class CreateGateDto {
  @ApiProperty()
  @IsString()
  siteId!: string;

  @ApiProperty({ example: 'GATE-MAIN' })
  @IsString()
  @MinLength(2)
  code!: string;

  @ApiProperty({ example: 'Main Vehicle Gate' })
  @IsString()
  name!: string;

  @ApiPropertyOptional({ enum: GATE_TYPES })
  @IsOptional()
  @IsIn([...GATE_TYPES])
  gateType?: (typeof GATE_TYPES)[number];
}

export class UpdateGateDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MinLength(2)
  code?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MinLength(2)
  name?: string;

  @ApiPropertyOptional({ enum: GATE_TYPES })
  @IsOptional()
  @IsIn([...GATE_TYPES])
  gateType?: (typeof GATE_TYPES)[number];

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  isActive?: boolean;
}

export class GateResponseDto {
  @ApiProperty() id!: string;
  @ApiProperty() organizationId!: string;
  @ApiProperty() siteId!: string;
  @ApiPropertyOptional() siteCode?: string | null;
  @ApiPropertyOptional() siteName?: string | null;
  @ApiProperty() code!: string;
  @ApiProperty() name!: string;
  @ApiProperty() gateType!: string;
  @ApiProperty() isActive!: boolean;
  @ApiProperty() createdAt!: Date;
}

export class CreateSitePostDto {
  @ApiProperty({ description: 'Site this guard duty post belongs to' })
  @IsString()
  siteId!: string;

  @ApiProperty({ example: 'POST-01' })
  @IsString()
  @MinLength(2)
  code!: string;

  @ApiProperty({ example: 'Main Gate Post' })
  @IsString()
  @MinLength(2)
  name!: string;

  @ApiPropertyOptional({ example: 'Static guard post beside the main entrance' })
  @IsOptional()
  @IsString()
  description?: string;
}

export class UpdateSitePostDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MinLength(2)
  code?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MinLength(2)
  name?: string;

  @ApiPropertyOptional({ nullable: true })
  @IsOptional()
  @IsString()
  description?: string | null;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  isActive?: boolean;
}

export class SitePostResponseDto {
  @ApiProperty() id!: string;
  @ApiProperty() organizationId!: string;
  @ApiProperty() siteId!: string;
  @ApiPropertyOptional() siteCode?: string | null;
  @ApiPropertyOptional() siteName?: string | null;
  @ApiProperty() code!: string;
  @ApiProperty() name!: string;
  @ApiPropertyOptional() description?: string | null;
  @ApiProperty() isActive!: boolean;
  @ApiProperty() createdAt!: Date;
  @ApiProperty() updatedAt!: Date;
}
