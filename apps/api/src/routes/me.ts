import { meResponseSchema, type MeResponse } from '@gmep-hej/contracts';
import { createViewMe } from '@gmep-hej/core';
import type { RouteModule } from './registrar';

export const meRoutes: RouteModule = (r) => {
  r.route({
    method: 'GET',
    path: '/me',
    action: 'auth.viewMe',
    response: meResponseSchema,
    handler: ({ viewer, deps }): Promise<MeResponse> => createViewMe(deps).execute(viewer),
  });
};
