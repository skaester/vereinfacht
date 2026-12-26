import { redirect } from 'next/navigation';

// Address of the former combined page
export default function Page() {
    redirect('/admin/tools/debit');
}
