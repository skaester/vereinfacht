import PatternWaves from '/public/svg/pattern_boxes.svg';

export default function Boxes() {
    return (
        <div className="bg-primary-500">
            <div className="from-white-solid/40 via-white-solid to-white-solid/40 absolute inset-0 bg-linear-to-r mix-blend-overlay"></div>
            <PatternWaves className="scale-125 opacity-10 mix-blend-multiply" />
        </div>
    );
}
