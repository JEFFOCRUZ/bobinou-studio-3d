declare module "clipper-lib" {
  type IntPoint = { X: number; Y: number };
  type Path = IntPoint[];
  type Paths = Path[];

  const ClipperLib: {
    version: string;
    JoinType: { jtSquare: number; jtRound: number; jtMiter: number; jtBevel: number };
    EndType: { etClosedPolygon: number; etClosedLine: number; etOpenButt: number; etOpenSquare: number; etOpenRound: number };
    PolyType: { ptSubject: number; ptClip: number };
    ClipType: { ctIntersection: number; ctUnion: number; ctDifference: number; ctXor: number };
    PolyFillType: { pftEvenOdd: number; pftNonZero: number; pftPositive: number; pftNegative: number };
    Clipper: new (InitOptions?: number) => {
      AddPath(path: Path, polyType: number, closed: boolean): boolean;
      AddPaths(paths: Paths, polyType: number, closed: boolean): boolean;
      Execute(clipType: number, solution: Paths, subjFill: number, clipFill: number): boolean;
    };
    ClipperOffset: new (miterLimit?: number, arcTolerance?: number) => {
      AddPath(path: Path, joinType: number, endType: number): void;
      AddPaths(paths: Paths, joinType: number, endType: number): void;
      Execute(solution: Paths, delta: number): void;
      Clear(): void;
    };
    Paths: new () => Paths;
  };

  export default ClipperLib;
}
