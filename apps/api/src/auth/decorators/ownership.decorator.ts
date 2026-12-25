import { SetMetadata } from '@nestjs/common';
import { OwnershipCheckConfig, OwnershipResource } from '../auth.types';

export const OWNERSHIP_KEY = 'edunexa_ownership';

export const CheckOwnership = (resource: OwnershipResource, paramName = 'id') =>
  SetMetadata(OWNERSHIP_KEY, { resource, paramName } satisfies OwnershipCheckConfig);
