/** Optional details of a member, by the section of the form they belong to. */
export const memberExtraFields = {
    more: [
        { name: 'company', label: 'member.company.label' },
        { name: 'mobileNumber', label: 'member.mobile_number.label' },
        { name: 'workPhoneNumber', label: 'member.work_phone_number.label' },
        { name: 'faxNumber', label: 'member.fax_number.label' },
        { name: 'nationality', label: 'member.nationality.label' },
        { name: 'functions', label: 'member.functions.label' },
        { name: 'huntingLicense', label: 'member.hunting_license.label' },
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

/** An empty input removes these values. */
export const clearableMemberFields = [
    'title',
    'email',
    'gender',
    'birthday',
    'phoneNumber',
    'address',
    'zipCode',
    'city',
    'country',
    ...memberExtraFields.more.map(({ name }) => name),
    ...memberExtraFields.association.map(({ name }) => name),
];
