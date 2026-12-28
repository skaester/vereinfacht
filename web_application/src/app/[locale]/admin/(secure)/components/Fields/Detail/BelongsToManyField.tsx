import Text from '@/app/components/Text/Text';
import { BelongsToManyDetailFieldDef } from '@/resources/resource';
import Link from 'next/link';

type Props<T> = BelongsToManyDetailFieldDef<T>;

export default function BelongsToManyField<T>({
    attribute: _attribute,
    label,
    value,
    basePath,
    displayProperty = 'title',
}: Props<T>) {
    const items = value as Array<{ id: string | number; [key: string]: any }>;

    return (
        <li className="mt-4">
            <Text className="mb-2 font-light text-slate-600 md:hyphens-auto">
                {label}
            </Text>
            {basePath ? (
                <div className="rounded-lg bg-white px-3 py-2 md:flex md:flex-col md:gap-4">
                    {items.length === 0 ? (
                        <Text preset="default" className="text-gray-500">
                            -
                        </Text>
                    ) : (
                        items.map((item) => (
                            <Link
                                key={item.id}
                                href={`${basePath}/${item.id}`}
                                className="text-base font-medium text-blue-500 hover:underline"
                            >
                                {item[displayProperty]}
                            </Link>
                        ))
                    )}
                </div>
            ) : null}
        </li>
    );
}
