import { Router, type IRouter } from "express";

const router: IRouter = Router();

const SPORTS = [
  {
    id: "badminton",
    name: "Badminton",
    description: "Analyze smash speed, rally patterns, court coverage, and shuttle tracking with pose-estimated biomechanics.",
    metrics: ["Smash Speed", "Rally Duration", "Court Coverage", "Net Kill Rate", "Backhand Accuracy"],
    icon: "🏸",
  },
  {
    id: "tennis",
    name: "Tennis",
    description: "Track serve velocity, stroke mechanics, tactical positioning, and rally statistics with temporal analysis.",
    metrics: ["Serve Speed", "First Serve %", "Rally Length", "Winners", "Unforced Errors"],
    icon: "🎾",
  },
  {
    id: "volleyball",
    name: "Volleyball",
    description: "Evaluate spike effectiveness, blocking technique, dig recovery, and team movement patterns.",
    metrics: ["Spike Success Rate", "Block Efficiency", "Dig Accuracy", "Serve Efficiency", "Setting Accuracy"],
    icon: "🏐",
  },
  {
    id: "basketball",
    name: "Basketball",
    description: "Measure shot mechanics, dribble patterns, defensive positioning, and player movement efficiency.",
    metrics: ["Shot Accuracy", "Dribble Speed", "Defense Rating", "Pass Accuracy", "Rebound Rate"],
    icon: "🏀",
  },
];

router.get("/sports", (_req, res): void => {
  res.json(SPORTS);
});

export default router;
