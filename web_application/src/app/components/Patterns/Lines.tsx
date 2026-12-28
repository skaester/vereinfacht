import PatternWaves from '/public/svg/pattern_lines.svg';

export default function Lines() {
    return (
        <div className="bg-primary-500">
            <div className="bg-white-solid/80 absolute inset-0 mix-blend-overlay"></div>
            {/* <div className="absolute inset-0 bg-white-solid/60 mix-blend-overlay"></div> */}
            <PatternWaves className="scale-125 opacity-10 mix-blend-multiply" />
        </div>
    );
}
