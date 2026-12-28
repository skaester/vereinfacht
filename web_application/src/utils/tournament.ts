/** One shooter with the result, as read from a file of the tournament program. */
export type TournamentRow = {
    first: string;
    last: string;
    birthYear: number | null;
    club: string;
    score: number;
    scoreMax: number;
    series: number[];
    place: number;
    /** Clay targets of all rounds shot, at least one shot each */
    targets: number;
};
export type Tournament = {
    name: string;
    discipline: string;
    starters: number;
    rows: TournamentRow[];
};

type Scores = Record<string, (number | string | null)[] | undefined>;
type Saved = {
    name?: string;
    discipline?: string;
    mode?: string;
    targets?: number | string;
    rounds?: number;
    djvPts?: number;
    roundDisc?: string[];
    scores?: Scores;
    scores2?: Scores;
    participants?: {
        id: string;
        startNo?: number;
        first?: string;
        last?: string;
        club?: string;
        birthYear?: number | string;
    }[];
};

/**
 * Same ranking as "Gesamtwertung" of the tournament program (score, rankRows).
 * Equal scores: hunting counts first hits, then skeet; after that the last
 * round decides, then the one before. Without a difference the place is shared.
 */
export function readTournament(text: string): Tournament | null {
    let data: Saved;
    try {
        data = JSON.parse(text);
    } catch {
        return null;
    }
    if (!Array.isArray(data?.participants) || typeof data.scores !== 'object') {
        return null;
    }

    const isHunting = data.mode === 'jagdlich';
    const targets = Number(data.targets) || (isHunting ? 15 : 25);
    const points = !isHunting || data.djvPts === 1 ? 1 : 5;
    const rounds = Array.from({ length: data.rounds || 0 }, (_, i) => i);
    const isSkeet = (round: number) =>
        data.discipline === 'Skeet' ||
        (data.discipline === 'Mixed' &&
            (data.roundDisc?.[round] || (round % 2 ? 'Skeet' : 'Trap')) ===
                'Skeet');
    const value = (scores: Scores | undefined, id: string, round: number) => {
        const found = scores?.[id]?.[round];
        return found === undefined || found === null || found === ''
            ? null
            : Number(found);
    };
    const total = (list: number[]) => list.reduce((a, b) => a + b, 0);

    const shooters = data.participants
        .map((person) => {
            const first = rounds.map((i) => value(data.scores, person.id, i));
            const second = rounds.map((i) =>
                isHunting ? value(data.scores2, person.id, i) : null,
            );
            const series = rounds.map((i) =>
                first[i] === null && second[i] === null
                    ? null
                    : ((first[i] ?? 0) + (second[i] ?? 0)) * points,
            );
            const skeet = rounds.filter(isSkeet);

            return {
                person,
                series,
                score: total(series.map((item) => item ?? 0)),
                hunting: isHunting
                    ? [
                          total(first.map((item) => item ?? 0)),
                          total(
                              skeet.map(
                                  (i) => (first[i] ?? 0) + (second[i] ?? 0),
                              ),
                          ),
                          total(skeet.map((i) => first[i] ?? 0)),
                      ]
                    : [],
            };
        })
        .filter(({ series }) => series.some((item) => item !== null));
    type Shooter = (typeof shooters)[number];

    const compare = (a: Shooter, b: Shooter) => {
        const keys = (item: Shooter) => [
            item.score,
            ...item.hunting,
            ...item.series.map((round) => round ?? 0).reverse(),
        ];
        const [x, y] = [keys(a), keys(b)];
        const index = x.findIndex((item, i) => item !== y[i]);
        return index < 0 ? 0 : y[index] - x[index];
    };
    shooters.sort(compare);

    const discipline = data.discipline || 'Trap';
    return {
        name: (data.name ?? '').trim().slice(0, 120),
        discipline:
            (discipline === 'Mixed' ? 'Trap und Skeet' : discipline) +
            (isHunting ? ' jagdlich' : ''),
        starters: shooters.length,
        rows: shooters.map((shooter) => {
            const shot = shooter.series.filter((item) => item !== null);
            return {
                first: (shooter.person.first ?? '').trim(),
                last: (shooter.person.last ?? '').trim(),
                birthYear: Number(shooter.person.birthYear) || null,
                club: (shooter.person.club ?? '').trim(),
                score: shooter.score,
                scoreMax: shot.length * targets * points,
                series: shot,
                place:
                    shooters.findIndex(
                        (other) => compare(other, shooter) === 0,
                    ) + 1,
                targets: shot.length * targets,
            };
        }),
    };
}
