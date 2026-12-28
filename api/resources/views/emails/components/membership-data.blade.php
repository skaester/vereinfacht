@php
    $showBillingData = isset($showBillingData) && $showBillingData === false ? false : true;
@endphp
**{{ trans_choice('membership.label', 1) }}**

- **@lang('membership.type'):** {{$membership->membershipType?->title}}
- **@lang('membership.start'):** {{\Illuminate\Support\Carbon::parse($membership->started_at)->isoFormat('L')}}
@if ($showBillingData)
@include('emails.components.cost-summary', ['membership' => $membership])
- **@lang('membership.bank_iban'):** {{ '•••• ' . substr((string) $membership->bank_iban, -4) }}
- **@lang('membership.bank_account_holder'):** {{$membership->bank_account_holder}}
- **{{ trans_choice('payment-period.label', 1) }}:** {{$membership->paymentPeriod?->title}}
- **@lang('membership.notes_application'):** {{$membership->notes}}
@if ($membership->mandate_reference)

**SEPA-Lastschriftmandat**

- **Mandatsreferenz:** {{$membership->mandate_reference}}
- **Erteilt am:** {{$membership->mandate_accepted_at->timezone('Europe/Berlin')->format('d.m.Y, H:i')}} Uhr

{{$membership->mandate_text}}
@endif
@endif
