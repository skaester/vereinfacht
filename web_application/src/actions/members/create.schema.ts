import { z } from 'zod';

const genderOptions = ['other', 'male', 'female'] as const;
const text = z.string().max(255).nullable().optional();

export const memberAttributesSchema = z.object({
    firstName: z.string().min(1),
    lastName: z.string().min(1),
    memberNumber: z.coerce.number().int().min(1).optional(),
    title: text,
    email: z.email().nullable().optional(),
    gender: z.enum(genderOptions).nullable().optional(),
    address: text,
    zipCode: text,
    city: text,
    country: text,
    preferredLocale: z.string().min(2).max(10).optional(),
    birthday: text,
    phoneNumber: text,
    company: text,
    mobileNumber: text,
    workPhoneNumber: text,
    faxNumber: text,
    nationality: text,
    functions: z.string().max(2000).nullable().optional(),
    huntingLicense: text,
    associationNumber: text,
    associationCardNumber: text,
    associationJoinedAt: text,
    stateAssociationJoinedAt: text,
    status: z.enum(['active', 'inactive']),
    hasConsentedMediaPublication: z.coerce.boolean().optional(),
});

export const memberRelationshipsSchema = z.object({
    club: z.object({
        data: z.object({
            id: z.string(),
            type: z.literal('clubs'),
        }),
    }),
    media: z
        .object({
            data: z.array(
                z.object({
                    id: z.string(),
                    type: z.literal('media'),
                }),
            ),
        })
        .optional(),
    membership: z
        .object({
            data: z
                .object({
                    id: z.string(),
                    type: z.literal('memberships'),
                })
                .nullable(),
        })
        .optional(),
    divisions: z
        .object({
            data: z.array(
                z.object({
                    id: z.string(),
                    type: z.literal('divisions'),
                }),
            ),
        })
        .optional(),
});

export const createMemberSchema = z.object({
    data: z.object({
        type: z.literal('members'),
        attributes: memberAttributesSchema,
        relationships: memberRelationshipsSchema.optional(),
    }),
});

export type CreateMemberParams = z.infer<typeof createMemberSchema>;
