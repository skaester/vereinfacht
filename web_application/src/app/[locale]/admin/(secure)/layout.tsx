import { getCurrentClub } from '@/actions/clubs/getCurrent';
import Navigation from '@/app/[locale]/admin/(secure)/components/Navigation/Navigation';
import {
    defaultClubPrimaryColor,
    hexToCssString,
    shouldUseDarkMode,
} from '@/utils/colors';
import { PropsWithChildren } from 'react';
import ContentContainer from './components/ContentContainer';
import { auth } from '@/utils/auth';
import { getPermissions } from '@/tools/access';
import { getBusinessYears } from '@/tools/business-year';
import { getBusinessYear } from '@/utils/business-year';
import { AccessProvider } from './components/AccessProvider';
import { MenuProvider } from './components/Navigation/MenuProvider';
import TopBar from './components/Navigation/TopBar';

export default async function SecureLayout({ children }: PropsWithChildren) {
    const club = await getCurrentClub();
    const session = await auth();
    const access = await getPermissions();
    const businessYear = {
        ...(await getBusinessYear()),
        years: await getBusinessYears(),
    };
    const clubPrimaryColor = club?.primaryColor ?? defaultClubPrimaryColor;

    return (
        <AccessProvider access={access}>
            <MenuProvider>
                <div
                    style={{
                        // @ts-expect-error: custom properties are not typed
                        ['--color-primary-500']:
                            hexToCssString(clubPrimaryColor),
                    }}
                    className={[
                        'shell bg-page flex min-h-screen w-full flex-col',
                        shouldUseDarkMode(clubPrimaryColor)
                            ? 'dark-primary'
                            : '',
                    ].join(' ')}
                >
                    <TopBar
                        clubLogoUrl={club?.logoUrl}
                        clubTitle={club?.title}
                        userName={session?.user?.attributes?.name}
                        businessYear={businessYear}
                    />

                    {/* "clip" instead of "hidden": the scroll bar of wide tables sticks to the window */}
                    <div className="shell-part flex w-full flex-1 flex-col overflow-clip md:flex-row">
                        <Navigation />
                        <div className="shell-part flex w-full min-w-0 flex-1 flex-col">
                            <ContentContainer>{children}</ContentContainer>
                        </div>
                    </div>
                </div>
            </MenuProvider>
        </AccessProvider>
    );
}
