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
import { AccessProvider } from './components/AccessProvider';
import { MenuProvider } from './components/Navigation/MenuProvider';
import TopBar from './components/Navigation/TopBar';

export default async function SecureLayout({ children }: PropsWithChildren) {
    const club = await getCurrentClub();
    const session = await auth();
    const access = await getPermissions();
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
                        'bg-backgroundGradient flex min-h-screen w-full flex-col',
                        shouldUseDarkMode(clubPrimaryColor)
                            ? 'dark-primary'
                            : '',
                    ].join(' ')}
                >
                    <TopBar
                        clubLogoUrl={club?.logoUrl}
                        clubTitle={club?.title}
                        userName={session?.user?.attributes?.name}
                    />

                    <div className="flex w-full flex-1 flex-col overflow-hidden md:flex-row">
                        <Navigation />
                        <div className="flex w-full flex-1 flex-col overflow-y-auto">
                            <ContentContainer>{children}</ContentContainer>
                        </div>
                    </div>
                </div>
            </MenuProvider>
        </AccessProvider>
    );
}
