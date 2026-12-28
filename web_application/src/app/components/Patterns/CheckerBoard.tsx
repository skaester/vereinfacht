import PatternWaves from '/public/svg/pattern_checker_board.svg';

export default function CheckerBoard() {
    return (
        <div className="bg-primary-500">
            <div className="from-white-solid to-white-solid/30 absolute inset-0 bg-linear-to-tr mix-blend-overlay"></div>
            <PatternWaves className="scale-125 opacity-10 mix-blend-multiply" />
        </div>
    );
}
