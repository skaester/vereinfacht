import { z } from 'zod';
import { baseListSchema } from '../base/list.schema';
import { membershipStatusOptions } from '../memberships/list.schema';

export const queryFilterSchema = z.string().optional();
export const memberHasMediaOptions = ['true', 'false'] as const;
export const memberSortingOptions = [
    'memberNumber',
    '-memberNumber',
    'fullName',
    '-fullName',
    'startedAt',
    '-startedAt',
    'type',
    '-type',
    'status',
    '-status',
    'ageClass',
    '-ageClass',
    'huntingLicense',
    '-huntingLicense',
    'weaponLicense',
    '-weaponLicense',
    'divisions',
    '-divisions',
] as const;

export const listMembersSchema = z.object({
    ...baseListSchema.shape,
    sort: z.array(z.enum(memberSortingOptions)).optional(),
    filter: z
        .object({
            query: z.string().optional(),
            membershipStatus: z
                .array(z.enum(membershipStatusOptions))
                .optional(),
            media: z.boolean().optional(),
            hasNotes: z.boolean().optional(),
            startsUp: z.boolean().optional(),
            supervisor: z.boolean().optional(),
            membershipId: z.string().optional(),
        })
        .optional(),
});

export type ListMembersParams = z.infer<typeof listMembersSchema>;
