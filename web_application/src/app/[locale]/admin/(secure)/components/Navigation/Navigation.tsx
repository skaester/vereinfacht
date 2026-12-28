import { getTranslations } from 'next-intl/server';
import { auth } from '@/utils/auth';
import { redirect } from 'next/navigation';
import MembershipsIcon from '/public/svg/memberships.svg';
import ClubIcon from '/public/svg/club.svg';
import ContactsIcon from '/public/svg/contacts.svg';
import DashboardIcon from '/public/svg/dashboard.svg';
import MembersIcon from '/public/svg/members.svg';
import StatementsIcon from '/public/svg/statements.svg';
import ReceiptesIcon from '/public/svg/receiptes.svg';
import DivisionsIcon from '/public/svg/divisions.svg';
import MembershipTypeIcon from '/public/svg/membership_type.svg';
import TaxAccountsIcon from '/public/svg/tax_accounts.svg';
import UsersIcon from '/public/svg/users.svg';
import {
    AlarmClockIcon,
    CakeIcon,
    DatabaseBackupIcon,
    FileSpreadsheetIcon,
    HandCoinsIcon,
    HeartHandshakeIcon,
    HistoryIcon,
    FileBadgeIcon,
    LandmarkIcon,
    MailIcon,
    PrinterIcon,
    RefreshCwIcon,
    ShieldCheckIcon,
    TrophyIcon,
    UserXIcon,
} from 'lucide-react';
import Menu from './Menu';
import { getPermissions } from '@/tools/access';
import { mayOpen } from '@/utils/may';
import MembershipsFilledIcon from '/public/svg/memberships_filled.svg';
import ClubFilledIcon from '/public/svg/club_filled.svg';
import ContactsFilledIcon from '/public/svg/contacts_filled.svg';
import DashboardFilledIcon from '/public/svg/dashboard_filled.svg';
import MembersFilledIcon from '/public/svg/members_filled.svg';
import StatementsFilledIcon from '/public/svg/statements_filled.svg';
import ReceiptesFilledIcon from '/public/svg/receiptes_filled.svg';
import DivisionsFilledIcon from '/public/svg/divisions_filled.svg';
import MembershipTypeFilledIcon from '/public/svg/membership_type_filled.svg';
import TaxAccountsFilledIcon from '/public/svg/tax_accounts_filled.svg';
import UsersFilledIcon from '/public/svg/users_filled.svg';

const outline = { size: 20, strokeWidth: 1.5 };
const bold = { size: 20, strokeWidth: 2.25 };

export default async function Navigation() {
    const t = await getTranslations();
    const session = await auth();

    if (!session || !session.club_id) {
        return redirect('/login');
    }

    const items = [
        {
            title: t('admin.general'),
            items: [
                {
                    href: '/admin/dashboard',
                    title: t('admin.dashboard'),
                    icon: <DashboardIcon />,
                    activeIcon: <DashboardFilledIcon />,
                },
                {
                    href: '/admin/members',
                    title: t('member.title.other'),
                    icon: <MembersIcon />,
                    activeIcon: <MembersFilledIcon />,
                },
                {
                    href: '/admin/supervisors',
                    title: t('supervisor.title'),
                    icon: <ShieldCheckIcon {...outline} />,
                    activeIcon: <ShieldCheckIcon {...bold} />,
                },
            ],
        },
        {
            title: t('admin.communication'),
            items: [
                {
                    href: '/admin/tools/emails',
                    title: t('tool.emails'),
                    icon: <MailIcon {...outline} />,
                    activeIcon: <MailIcon {...bold} />,
                },
                {
                    href: '/admin/tools/letters',
                    title: t('tool.letters'),
                    icon: <PrinterIcon {...outline} />,
                    activeIcon: <PrinterIcon {...bold} />,
                },
                {
                    href: '/admin/tools/jubilee',
                    title: t('tool.jubilee'),
                    icon: <CakeIcon {...outline} />,
                    activeIcon: <CakeIcon {...bold} />,
                },
                {
                    href: '/admin/weapons',
                    title: t('weapon.title'),
                    icon: <FileBadgeIcon {...outline} />,
                    activeIcon: <FileBadgeIcon {...bold} />,
                },
            ],
        },
        {
            title: t('admin.finances'),
            items: [
                {
                    href: '/admin/memberships',
                    title: t('admin.memberships'),
                    icon: <MembershipsIcon />,
                    activeIcon: <MembershipsFilledIcon />,
                },
                {
                    href: '/admin/finances/statements',
                    title: t('statement.title.other'),
                    icon: <StatementsIcon />,
                    activeIcon: <StatementsFilledIcon />,
                },
                {
                    href: '/admin/finances/receipts',
                    title: t('receipt.title.other'),
                    icon: <ReceiptesIcon />,
                    activeIcon: <ReceiptesFilledIcon />,
                },
                {
                    href: '/admin/finances/contacts',
                    title: t('admin.contacts'),
                    icon: <ContactsIcon />,
                    activeIcon: <ContactsFilledIcon />,
                },
                {
                    href: '/admin/tools/debit',
                    title: t('tool.debit'),
                    icon: <LandmarkIcon {...outline} />,
                    activeIcon: <LandmarkIcon {...bold} />,
                },
                {
                    href: '/admin/tools/single',
                    title: t('tool.single'),
                    icon: <HandCoinsIcon {...outline} />,
                    activeIcon: <HandCoinsIcon {...bold} />,
                },
                {
                    href: '/admin/tools/open',
                    title: t('tool.open'),
                    icon: <AlarmClockIcon {...outline} />,
                    activeIcon: <AlarmClockIcon {...bold} />,
                },
                {
                    href: '/admin/tools/donation',
                    title: t('tool.donation'),
                    icon: <HeartHandshakeIcon {...outline} />,
                    activeIcon: <HeartHandshakeIcon {...bold} />,
                },
            ],
        },
        {
            title: t('admin.tools'),
            items: [
                {
                    href: '/admin/tools/export',
                    title: t('tool.export'),
                    icon: <FileSpreadsheetIcon {...outline} />,
                    activeIcon: <FileSpreadsheetIcon {...bold} />,
                },
                {
                    href: '/admin/age-classes',
                    title: t('tool.age_classes'),
                    icon: <TrophyIcon {...outline} />,
                    activeIcon: <TrophyIcon {...bold} />,
                },
                {
                    href: '/admin/cleanup',
                    title: t('admin.cleanup'),
                    icon: <UserXIcon {...outline} />,
                    activeIcon: <UserXIcon {...bold} />,
                },
                {
                    href: '/admin/change-log',
                    title: t('change_log.title'),
                    icon: <HistoryIcon {...outline} />,
                    activeIcon: <HistoryIcon {...bold} />,
                },
                {
                    href: '/admin/backup',
                    title: t('admin.backup'),
                    icon: <DatabaseBackupIcon {...outline} />,
                    activeIcon: <DatabaseBackupIcon {...bold} />,
                },
                {
                    href: '/admin/update',
                    title: t('admin.update'),
                    icon: <RefreshCwIcon {...outline} />,
                    activeIcon: <RefreshCwIcon {...bold} />,
                },
            ],
        },
        {
            title: t('admin.settings'),
            items: [
                {
                    href: '/admin/club',
                    title: t('club.title.one'),
                    icon: <ClubIcon />,
                    activeIcon: <ClubFilledIcon />,
                },
                {
                    href: '/admin/divisions',
                    title: t('division.title.other'),
                    icon: <DivisionsIcon />,
                    activeIcon: <DivisionsFilledIcon />,
                },
                {
                    href: '/admin/membership-types',
                    title: t('membership_type.title.other'),
                    icon: <MembershipTypeIcon />,
                    activeIcon: <MembershipTypeFilledIcon />,
                },
                {
                    href: '/admin/tax-accounts',
                    title: t('tax_account.title.other'),
                    icon: <TaxAccountsIcon />,
                    activeIcon: <TaxAccountsFilledIcon />,
                },
                {
                    href: '/admin/users',
                    title: t('user.title.other'),
                    icon: <UsersIcon />,
                    activeIcon: <UsersFilledIcon />,
                },
            ],
        },
    ];

    const access = await getPermissions();
    const visible = items
        .map((group) => ({
            ...group,
            items: group.items.filter(({ href }) => mayOpen(access, href)),
        }))
        .filter((group) => group.items.length > 0);

    return <Menu items={visible} />;
}
