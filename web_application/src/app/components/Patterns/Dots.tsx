import PatternDots from '/public/svg/pattern_dots.svg';

export default function Dots() {
    return (
        <div className="bg-primary-500">
            <div className="from-white-solid/80 to-white-solid/20 absolute inset-0 bg-linear-to-b mix-blend-overlay"></div>
            <PatternDots className="scale-125 opacity-10 mix-blend-multiply" />
        </div>
    );
}
