import LogoImage from '@/app/components/LogoImage';
import Empty from '@/app/components/Empty';

interface Props {
    value?: string;
}

export default function ImageField({ value }: Props) {
    if (!value || value === '') {
        return <Empty text={'–'} />;
    }

    return (
        <div className="flex h-12 items-center">
            <LogoImage src={value} alt="Logo" height={48} width={48} />
        </div>
    );
}
