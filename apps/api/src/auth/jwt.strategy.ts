import { Injectable, UnauthorizedException } from '@nestjs/common';
import { PassportStrategy } from '@nestjs/passport';
import { ExtractJwt, Strategy } from 'passport-jwt';
import { ConfigService } from '@nestjs/config';
import { OrganizationPlan, UserRole } from '@prisma/client';
import { JwtPayload } from '@ximchistka/shared';
import { PrismaService } from '../prisma/prisma.service';
import { isDemoPeriodExpired } from './demo-expiry';

@Injectable()
export class JwtStrategy extends PassportStrategy(Strategy) {
  constructor(
    config: ConfigService,
    private prisma: PrismaService,
  ) {
    super({
      jwtFromRequest: ExtractJwt.fromAuthHeaderAsBearerToken(),
      ignoreExpiration: false,
      secretOrKey: config.get<string>('JWT_SECRET') ?? 'dev-jwt-secret',
    });
  }

  async validate(payload: JwtPayload) {
    const user = await this.prisma.user.findUnique({
      where: { id: payload.sub },
      include: { userBranches: true, customerProfile: true, organization: true },
    });
    if (!user || !user.isActive) return null;

    let demoExpired = false;
    if (user.role !== UserRole.platform_admin && user.role !== UserRole.customer) {
      if (!user.organization) {
        throw new UnauthorizedException('Tashkilot topilmadi');
      }
      const org = user.organization;
      if (!org.isActive || org.plan === OrganizationPlan.suspended) {
        throw new UnauthorizedException('Tashkilot faol emas');
      }
      if (isDemoPeriodExpired(org)) {
        demoExpired = true;
        // Har so'rovda DB update qilmaslik — so'rovlar navbatini bloklamaslik uchun
        if (org.plan === OrganizationPlan.demo) {
          void this.prisma.organization
            .update({
              where: { id: org.id },
              data: { plan: OrganizationPlan.expired },
            })
            .catch(() => undefined);
        }
      }
    }

    return {
      id: user.id,
      role: user.role,
      organizationId: user.organizationId,
      branchIds: user.userBranches.map((b) => b.branchId),
      customerProfileId: user.customerProfile?.id,
      fullName: user.fullName,
      phone: user.phone,
      demoExpired,
    };
  }
}
