<?php

namespace App\JsonApi\Sorting;

use App\Models\Receipt;

/** The columns of the lists of the finances. */
class FinanceSorts
{
    /** @return list<ColumnSort> */
    public static function forReceipts(): array
    {
        $signed = "CASE WHEN receipts.receipt_type = 'expense' THEN -receipts.amount ELSE receipts.amount END";
        $count = '(SELECT COUNT(*) FROM transactions WHERE transactions.receipt_id = receipts.id)';
        $sum = '(SELECT SUM(transactions.amount) FROM transactions WHERE transactions.receipt_id = receipts.id)';
        $class = str_replace('\\', '_', (new Receipt)->getMorphClass());

        return array_map(fn (ColumnSort $sort) => $sort->then('receipts.reference_number'), [
            ColumnSort::text('receiptType', 'receipts.receipt_type'),
            ColumnSort::text('referenceNumber', 'receipts.reference_number'),
            ColumnSort::value('bookingDate', 'receipts.booking_date'),
            // Not assigned, partly, completely
            ColumnSort::value('status', "CASE WHEN $count = 0 THEN 0 WHEN receipts.tax_account_id IS NOT NULL AND $sum = receipts.amount THEN 2 ELSE 1 END"),
            // The underscore stands for the backslash, which every database writes in another way
            ColumnSort::value('media', "SELECT COUNT(*) FROM media WHERE media.model_type LIKE '$class' AND media.model_id = receipts.id"),
            ColumnSort::text('financeContact', "SELECT COALESCE(NULLIF(finance_contacts.company_name, ''), CONCAT_WS(' ', finance_contacts.first_name, finance_contacts.last_name)) FROM finance_contacts WHERE finance_contacts.id = receipts.finance_contact_id"),
            ColumnSort::value('transactions', $count),
            ColumnSort::value('amount', $signed),
        ]);
    }

    /** @return list<ColumnSort> */
    public static function forStatements(): array
    {
        $title = '(SELECT COALESCE(transactions.bank_account_holder, transactions.title) FROM transactions WHERE transactions.statement_id = statements.id ORDER BY transactions.id LIMIT 1)';
        $count = fn (string $more = '') => "(SELECT COUNT(*) FROM transactions WHERE transactions.statement_id = statements.id$more)";
        $open = $count(' AND transactions.receipt_id IS NULL');

        return array_map(fn (ColumnSort $sort) => $sort->then($title), [
            ColumnSort::text('title', $title),
            ColumnSort::text('statementType', 'statements.statement_type'),
            ColumnSort::value('date', 'statements.date'),
            // Not assigned, partly, completely
            ColumnSort::value('status', "CASE WHEN $open = {$count()} THEN 0 WHEN $open = 0 THEN 2 ELSE 1 END"),
            ColumnSort::text('financeAccount', 'SELECT finance_accounts.title FROM finance_accounts WHERE finance_accounts.id = statements.finance_account_id'),
            ColumnSort::value('amount', '(SELECT SUM(transactions.amount) FROM transactions WHERE transactions.statement_id = statements.id)'),
        ]);
    }

    /** @return list<ColumnSort> */
    public static function forContacts(): array
    {
        $name = "CONCAT_WS(' ', finance_contacts.first_name, finance_contacts.last_name)";

        return array_map(fn (ColumnSort $sort) => $sort->then("COALESCE(NULLIF(finance_contacts.company_name, ''), $name)"), [
            ColumnSort::text('contactType', 'finance_contacts.contact_type'),
            ColumnSort::text('fullName', "TRIM($name)"),
            ColumnSort::text('companyName', 'finance_contacts.company_name'),
            ColumnSort::text('city', 'finance_contacts.city'),
            ColumnSort::text('email', 'finance_contacts.email'),
        ]);
    }
}
