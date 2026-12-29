'use client';
import { useTranslations } from 'next-intl';

import Edit from '@/app/components/Button/Edit';
import DataDisplay from '@/app/components/DataDisplay/DataDisplay';
import FormIntro from '@/app/components/FormIntro';
import Checkbox from '@/app/components/Input/Checkbox';
import Text from '@/app/components/Text/Text';
import ErrorComponent from '@/app/[locale]/error';
import { useApplication } from '@/hooks/application/useApplication';
import { useTabs } from '@/hooks/tabs/useTabs';
import { Club } from '@/types/models';
import { usePathname, useRouter } from 'next/navigation';
import { FormEvent, useState } from 'react';
import BackButton from './Buttons/BackButton';
import ButtonContainer from './Buttons/ButtonContainer';
import ConfirmButton from './Buttons/ConfirmButton';
import IconPerson from '/public/svg/person.svg';
import TextAreaInput from '@/app/components/Input/TextAreaInput';
import CostSummary from './CostSummary/CostSummary';
import { TextLink } from '@/app/components/TextLink';

interface SummaryFormProps {
    club: Club;
    /** The SEPA mandate to agree to, if the club collects it online */
    mandate: string | null;
}

export default function SummaryForm({ club, mandate }: SummaryFormProps) {
    const t = useTranslations();
    const tabs = useTabs();
    const { application, dispatch } = useApplication();
    const pathname = usePathname();
    const router = useRouter();
    const [isLoading, setIsLoading] = useState(false);
    const [clubTermsAccepted, setClubTermsAccepted] = useState(false);
    const [vereinfachtTermsAccepted, setVereinfachtTermsAccepted] =
        useState(false);
    const [mandateAccepted, setMandateAccepted] = useState(false);
    const [showError, setShowError] = useState<Error>();
    // Spam protection: hidden from humans, but filled in by bots.
    const [honeypot, setHoneypot] = useState('');

    const membershipType = application.membership.membershipType;
    const membership = application.membership;
    const members = application.members;

    const handleInputChange = (name: string, value: string | number) => {
        dispatch({
            type: 'update_membership',
            payload: {
                ...membership,
                [name]: value,
            },
        });
    };

    const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
        event.preventDefault();
        try {
            setIsLoading(true);
            const response = await fetch(
                pathname.replace('apply', 'create-membership'),
                {
                    method: 'POST',
                    body: JSON.stringify({
                        application,
                        honeypot,
                        mandate: mandateAccepted ? mandate : null,
                    }),
                },
            );
            setIsLoading(false);

            if (!response.ok && response.status === 422) {
                // @todo: show error toast instead of generic error page?
                throw new Error(response.statusText);
            }
            if (!response.ok) {
                throw new Error(t('error.membership_failed'));
            }

            router.push(
                pathname.replace('apply', 'success') +
                    `?membershipType=${membershipType.title}`,
            );
        } catch (error) {
            setShowError(error as Error);
        }
    };

    return (
        <>
            <form onSubmit={handleSubmit}>
                <div
                    aria-hidden="true"
                    className="absolute -left-[9999px] h-px w-px overflow-hidden"
                >
                    <label htmlFor="website">Website</label>
                    <input
                        id="website"
                        name="website"
                        type="text"
                        tabIndex={-1}
                        autoComplete="off"
                        value={honeypot}
                        onChange={(event) => setHoneypot(event.target.value)}
                    />
                </div>
                <div className="mx-auto max-w-4xl px-6">
                    <FormIntro headline={t('application.headline_summary')} />
                    <div className="mb-8 md:flex md:gap-x-12">
                        <div className="mb-4 flex-1 space-y-4 md:mb-0">
                            <div>
                                <div className="mb-auto flex h-12 items-center justify-between">
                                    <Text preset="label">
                                        {t(
                                            'application.summary.label.your_membership',
                                        )}
                                    </Text>
                                    <Edit onClick={() => tabs.goToTab(0)} />
                                </div>
                                <CostSummary
                                    allowVoluntaryContribution={
                                        club.allowVoluntaryContribution
                                    }
                                    handleInputChange={handleInputChange}
                                    juniorLimit={
                                        Math.max(
                                            ...(club.membershipTypes ?? []).map(
                                                ({ ageLimit }) => ageLimit ?? 0,
                                            ),
                                            0,
                                        ) || 21
                                    }
                                />
                            </div>
                        </div>
                        <div className="flex-1 space-y-4 md:mt-12">
                            <DataDisplay
                                label={t(
                                    'application.summary.label.start_of_membership',
                                )}
                                onEdit={() => tabs.goToTab(3)}
                            >
                                <Text>
                                    {new Date(
                                        membership.startedAt,
                                    ).toLocaleDateString('de-DE', {
                                        day: '2-digit',
                                        month: '2-digit',
                                        year: 'numeric',
                                    })}
                                </Text>
                            </DataDisplay>
                            <DataDisplay
                                label={t('application.summary.label.billing')}
                                onEdit={() => tabs.goToTab(3)}
                            >
                                <Text>{membership.bankIban}</Text>
                                <Text>{membership.bankAccountHolder}</Text>
                                {Boolean(membership.paymentPeriod?.id) && (
                                    <Text>{`${t('payment_period.title.one')}. ${
                                        membership.paymentPeriod?.title
                                    }`}</Text>
                                )}
                            </DataDisplay>
                            <DataDisplay
                                label={t('application.summary.label.persons')}
                                labelElement={
                                    <div className="flex">
                                        {members.map((_, i) => (
                                            <IconPerson
                                                key={`person-icon-${i}`}
                                                className="fill-current"
                                            />
                                        ))}
                                    </div>
                                }
                                onEdit={() => tabs.goToTab(1)}
                            >
                                <Text>
                                    {members.map((m) => m.firstName).join(', ')}
                                </Text>
                            </DataDisplay>
                            <DataDisplay
                                label={t('application.summary.label.contact')}
                                onEdit={() => tabs.goToTab(1)}
                            >
                                <Text className="leading-tight">
                                    {members[0].firstName} {members[0].lastName}
                                </Text>
                                <Text className="leading-tight">
                                    {members[0].address}
                                </Text>
                                <Text className="leading-tight">
                                    {members[0].zipCode} {members[0].city}
                                </Text>
                                <Text className="leading-tight">
                                    {t(
                                        `contact.country_options.${members[0].country}`,
                                    )}
                                </Text>
                            </DataDisplay>
                            {members.map((member, index) => (
                                <p key={index} data-cy="summary-permits">
                                    {members.length > 1 &&
                                        `${member.firstName} ${member.lastName}: `}
                                    {t('application.permits.summary', {
                                        card: String(
                                            member.hasYellowWeaponLicense,
                                        ),
                                        hunter: String(
                                            member.hasHuntingLicense,
                                        ),
                                    })}
                                    {member.weaponAuthorityEmail &&
                                        ` · ${t('application.permits.authority_short')}: ${member.weaponAuthorityEmail}`}
                                </p>
                            ))}
                            <TextAreaInput
                                id="notes"
                                name="notes"
                                value={membership.notes}
                                label={t('membership.notes.application_label')}
                                placeholder={t('membership.notes.placeholder')}
                                maxLength={1500}
                                pattern="text"
                                onChange={(event) => {
                                    handleInputChange(
                                        'notes',
                                        event.target.value,
                                    );
                                }}
                            />
                        </div>
                    </div>
                    <div className="space-y-4">
                        <Checkbox
                            id="club-terms-accepted"
                            handleChange={(e) =>
                                setClubTermsAccepted(e.target.checked)
                            }
                            required
                            defaultValue={clubTermsAccepted}
                        >
                            {t.rich(
                                mandate
                                    ? 'application.summary.checkbox.club_terms_only'
                                    : 'application.summary.checkbox.club_terms',
                                {
                                    constitutionLink: (chunks) => (
                                        <TextLink
                                            href={club.constitutionUrl}
                                            target="_blank"
                                        >
                                            {chunks}
                                        </TextLink>
                                    ),
                                    contributionLink: (chunks) => (
                                        <TextLink
                                            href={club.contributionStatementUrl}
                                            target="_blank"
                                        >
                                            {chunks}
                                        </TextLink>
                                    ),
                                    privacyLink: (chunks) => (
                                        <TextLink
                                            href={club.privacyStatementUrl}
                                            target="_blank"
                                        >
                                            {chunks}
                                        </TextLink>
                                    ),
                                },
                            )}
                        </Checkbox>
                        {mandate && (
                            <Checkbox
                                id="mandate-accepted"
                                handleChange={(e) =>
                                    setMandateAccepted(e.target.checked)
                                }
                                required
                                defaultValue={mandateAccepted}
                            >
                                <strong>
                                    {t('application.summary.checkbox.mandate')}
                                </strong>{' '}
                                {mandate}{' '}
                                {t(
                                    'application.summary.checkbox.mandate_account',
                                    {
                                        holder: membership.bankAccountHolder,
                                        iban: membership.bankIban,
                                    },
                                )}
                            </Checkbox>
                        )}
                        <Checkbox
                            id="vereinfacht-terms-accepted"
                            handleChange={(e) =>
                                setVereinfachtTermsAccepted(e.target.checked)
                            }
                            required
                            defaultValue={vereinfachtTermsAccepted}
                        >
                            {t.rich(
                                'application.summary.checkbox.vereinfacht_terms',
                                {
                                    privacyLink: (chunks) => (
                                        <TextLink
                                            href={club.privacyStatementUrl}
                                            target="_blank"
                                        >
                                            {chunks}
                                        </TextLink>
                                    ),
                                },
                            )}
                        </Checkbox>
                    </div>
                </div>
                <ButtonContainer>
                    <BackButton onClick={tabs.goToPreviousTab} />
                    <ConfirmButton isLoading={isLoading} />
                </ButtonContainer>
            </form>
            {showError ? <ErrorComponent error={showError} /> : null}
        </>
    );
}
