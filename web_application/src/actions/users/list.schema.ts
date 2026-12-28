import { z } from 'zod';
import { baseListSchema } from '../base/list.schema';

export const userSortingOptions = [
    'name',
    '-name',
    'lastLoginAt',
    '-lastLoginAt',
] as const;

export const listUsersSchema = z.object({
    ...baseListSchema.shape,
    sort: z.array(z.enum(userSortingOptions)).optional(),
});

export type ListUsersParams = z.infer<typeof listUsersSchema>;
