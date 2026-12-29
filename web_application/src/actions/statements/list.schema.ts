import { z } from 'zod';
import { baseListSchema } from '../base/list.schema';

export const statementSortingOptions = [
    'title',
    '-title',
    'statementType',
    '-statementType',
    'date',
    '-date',
    'status',
    '-status',
    'financeAccount',
    '-financeAccount',
    'amount',
    '-amount',
] as const;

export const statementTypeOptions = ['collective', 'individual'] as const;

export const listStatementsSchema = z.object({
    ...baseListSchema.shape,
    sort: z.array(z.enum(statementSortingOptions)).optional(),
    filter: z
        .object({
            financeAccountId: z.string().optional(),
            statementType: z.enum(statementTypeOptions).optional(),
            date: z.object({ from: z.string(), to: z.string() }).optional(),
        })
        .optional(),
});

export type ListStatementsParams = z.infer<typeof listStatementsSchema>;
