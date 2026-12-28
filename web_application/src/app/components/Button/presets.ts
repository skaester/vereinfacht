export const BUTTON_BASE_CLASSES =
    'py-2 block leading-tight text-center relative transition-all cursor-pointer';

export const BUTTON_SIZE_CLASSES = {
    default: 'rounded-lg text-sm h-10 font-medium',
};

export const BUTTON_PRESETS = {
    primary:
        'px-4 bg-btnBgPrimary text-white-solid shadow-buttonPrimary hover:bg-btnBgPrimaryHover',
    secondary:
        'rounded-none px-4 text-slate-600 hover:text-slate-900 disabled:text-slate-600',
    outline:
        'px-4 text-blue-500 hover:bg-btnBgTertiaryHover disabled:text-slate-600 border-blue-500 border',
};

export type ButtonPresets = keyof typeof BUTTON_PRESETS;
export type ButtonSizes = keyof typeof BUTTON_SIZE_CLASSES;
