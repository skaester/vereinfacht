'use server';

import { updateTag } from 'next/cache';
import { z } from 'zod';
import type { ActionState } from '@/types/form-actions';
import { update } from '../updateAdminResources';
import { validateAndRunAction } from '../validateForm';

// A new club has none of these pages yet, so they may stay empty
const optionalUrl = z
    .string()
    .regex(/^(https?:\/\/\S+)?$/)
    .max(1000)
    .optional();

const updateClubSchema = z.object({
    title: z.string().min(2).max(255),
    extendedTitle: z.string().min(2).max(255).meta({
        description: 'club.extended_title.help',
    }),
    address: z.string().min(2).max(255).meta({
        label: 'contact.address.label',
    }),
    zipCode: z.string().min(2).max(255).meta({
        label: 'contact.zip_code.label',
    }),
    city: z.string().min(2).max(255).meta({
        label: 'contact.city.label',
    }),
    country: z.string().min(2).max(255).meta({
        label: 'contact.country.label',
    }),
    email: z.string().email(),
    websiteUrl: optionalUrl.meta({
        description: 'club.website_url.help',
    }),
    // An address, an uploaded picture (see LogoField) or no logo at all
    logoUrl: z
        .string()
        .regex(/^(https?:\/\/\S+|\/api\/club-logo\/\d+-[0-9a-f]{16}\.png)?$/)
        .max(1000)
        .optional()
        .meta({
            description: 'club.logo_url.help',
        }),
    privacyStatementUrl: optionalUrl.meta({
        description: 'club.privacy_statement_url.help',
    }),
    contributionStatementUrl: optionalUrl.meta({
        description: 'club.contribution_statement_url.help',
    }),
    constitutionUrl: optionalUrl.meta({
        description: 'club.constitution_url.help',
    }),
    membershipStartCycleType: z.enum(['daily', 'monthly']).meta({
        description: 'club.membership_start_cycle_type.help',
    }),
    // why we are using a boolean / checkbox type this way? see: https://github.com/colinhacks/zod/issues/1630
    allowVoluntaryContribution: z
        .enum(['0', '1', 'true', 'false'])
        .transform((value) => value === 'true' || value === '1'),
    hasConsentedMediaPublicationIsRequired: z
        .enum(['0', '1', 'true', 'false'])
        .meta({
            description:
                'club.has_consented_media_publication_is_required.help',
        })
        .transform((value) => value === 'true' || value === '1'),
    hasConsentedMediaPublicationDefaultValue: z
        .enum(['0', '1', 'true', 'false'])
        .transform((value) => value === 'true' || value === '1'),
});

export type UpdateClubData = z.infer<typeof updateClubSchema>;

export async function getUpdateClubSchema() {
    return updateClubSchema;
}

export async function updateClub(
    id: string,
    _previousState: ActionState,
    formData: FormData,
) {
    return await validateAndRunAction(
        updateClubSchema,
        formData,
        (data) => update('clubs', id, data),
        () => {
            // At once: an outdated form would overwrite newer data
            updateTag('clubs');
        },
    );
}
