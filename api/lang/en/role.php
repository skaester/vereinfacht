<?php

return [
    'label' => 'Role|Roles',
    'names' => [
        'club admin' => 'Admin',
        'club treasurer' => 'Treasurer',
    ],
    'name_help' => 'For example secretary. The characters | . , are not allowed.',
    'users_count' => 'Users',
    'areas' => [
        'members' => 'Members',
        'memberships' => 'Memberships',
        'finances' => 'Finances',
        'tools' => 'Tools',
        'settings' => 'Club settings',
        'users' => 'Manage users',
    ],
    'areas_help' => [
        'members' => 'Name, address, email and birthday. Editing includes viewing the memberships.',
        'memberships' => 'Fees and bank details (IBAN), and the members.',
        'finances' => 'Statements, receipts, contacts and accounts of the club.',
        'tools' => 'Serial letters, emails, direct debit, donations and Excel export. Also allows collecting fees and shows bank details.',
        'settings' => 'Club data, divisions, membership types and tax accounts.',
        'users' => 'Careful: whoever manages users can assign any role, including Admin.',
    ],
    'levels' => [
        'none' => 'No access',
        'view' => 'View',
        'edit' => 'Edit',
        'allowed' => 'Allowed',
    ],
    'in_use' => 'This role is still in use',
    'in_use_help' => 'It is assigned to :count user. Assign another role under "Users" first.|It is assigned to :count users. Assign another role under "Users" first.',
];
