import Empty from '@/app/components/Empty';
import Text from '@/app/components/Text/Text';

interface Props {
    value?: string;
}

export default function HtmlField({ value }: Props) {
    if (value === null || value === undefined || value === '') {
        return <Empty text={'–'} />;
    }

    return (
        <Text tag="div" className="hyphens-auto">
            <div
                className="[&_ol]:list-decimal [&_ol]:pl-6 [&_p]:mb-2 [&_ul]:list-disc [&_ul]:pl-6"
                dangerouslySetInnerHTML={{
                    __html: value,
                }}
            />
        </Text>
    );
}
