import { getTwoFactor } from '@/actions/two-factor';
import MessageBox from '@/app/components/MessageBox';
import TwoFactorSettings from './two-factor-settings';

export default async function Page() {
    const state = await getTwoFactor();

    return 'error' in state ? (
        <MessageBox preset="error" message={state.error} />
    ) : (
        <TwoFactorSettings initial={state} />
    );
}
