'use server';

import type { FormActionState } from '@/types/form-actions';
import { createAuthenticatedAction, handleApiResponse } from '@/lib/api/utils';
import updateFormAction from '../base/update';
import { clearableMemberFields } from './extra-fields';
import { UpdateMemberParams, updateMemberSchema } from './update.schema';

export const updateMember = createAuthenticatedAction(
    'update',
    'members',
    updateMemberSchema,
    async (body, client) => {
        const attributes = body.data.attributes as Record<string, unknown>;
        clearableMemberFields.forEach((name) => {
            if (name in attributes) attributes[name] ??= null;
        });

        // @ts-expect-error: path exists in backend but generated schema may lag
        const response = await client.PATCH('/members/{member}', {
            params: {
                path: { member: body.data.id },
            },
            body,
        });

        return handleApiResponse(response, 'Failed to update member');
    },
);

export async function updateMemberFormAction(
    id: string,
    previousState: FormActionState,
    formData: FormData,
) {
    return await updateFormAction<UpdateMemberParams>(
        previousState,
        updateMember,
        formData,
        {
            data: {
                id,
                type: 'members',
            },
        },
    );
}
