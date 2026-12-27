/** Optional details of a member, by the section of the form they belong to. */
export const memberExtraFields = {
    more: [
        { name: 'company', label: 'member.company.label' },
        { name: 'mobileNumber', label: 'member.mobile_number.label' },
        { name: 'workPhoneNumber', label: 'member.work_phone_number.label' },
        { name: 'faxNumber', label: 'member.fax_number.label' },
        { name: 'nationality', label: 'member.nationality.label' },
        { name: 'functions', label: 'member.functions.label' },
        {
            name: 'hasHuntingLicense',
            label: 'member.has_hunting_license.label',
            type: 'boolean',
        },
        {
            name: 'huntingLicenseValidUntil',
            label: 'member.hunting_license_valid_until.label',
            type: 'date',
        },
        {
            name: 'isRangeSupervisor',
            label: 'supervisor.short',
            type: 'boolean',
        },
    ],
    association: [
        { name: 'associationNumber', label: 'member.association_number.label' },
        {
            name: 'associationCardNumber',
            label: 'member.association_card_number.label',
        },
        {
            name: 'associationJoinedAt',
            label: 'member.association_joined_at.label',
            type: 'date',
        },
        {
            name: 'stateAssociationJoinedAt',
            label: 'member.state_association_joined_at.label',
            type: 'date',
        },
    ],
} as const;
