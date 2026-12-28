import PatternWaves from '/public/svg/pattern_triangles.svg';

export default function Triangles() {
    return (
        <div className="bg-primary-500">
            <div className="bg-white-solid/80 absolute inset-0 mix-blend-overlay"></div>
            <PatternWaves className="scale-125 opacity-30 mix-blend-multiply" />
        </div>
    );
}
