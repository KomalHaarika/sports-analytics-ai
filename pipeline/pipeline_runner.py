"""
Full Pipeline Orchestrator
==========================
Ties together all modules: video processing → feature extraction →
temporal analysis → report output.

Usage:
    python pipeline_runner.py --video match.mp4 --sport badminton --title "Training Session 1"

Or programmatically:
    from pipeline_runner import run_full_pipeline
    report = run_full_pipeline("match.mp4", sport="badminton", title="My Match")
    print(report["overallScore"])
"""

import argparse
import json
import logging
import sys
from pathlib import Path

logging.basicConfig(
    level=logging.INFO,
    format="%(asctime)s [%(levelname)s] %(name)s: %(message)s",
)
logger = logging.getLogger(__name__)

SUPPORTED_SPORTS = ["badminton", "tennis", "volleyball", "basketball"]


def run_full_pipeline(
    video_path: str,
    sport: str,
    title: str,
    analysis_id: int = 1,
    output_dir: str = "./output",
    frame_interval: int = 5,
) -> dict:
    """
    Execute the complete sports analysis pipeline.

    Args:
        video_path: Path to input video file
        sport: One of: badminton, tennis, volleyball, basketball
        title: Human-readable analysis title
        analysis_id: Integer ID for this analysis run
        output_dir: Directory for intermediate and final outputs
        frame_interval: Extract every N frames (lower = more accurate, slower)

    Returns:
        dict: Full analysis report (matches AnalysisReport schema)
    """
    if sport not in SUPPORTED_SPORTS:
        raise ValueError(f"Unsupported sport: {sport}. Choose from {SUPPORTED_SPORTS}")

    out = Path(output_dir)
    out.mkdir(parents=True, exist_ok=True)
    csv_path = str(out / f"features_{analysis_id}.csv")
    report_path = str(out / f"report_{analysis_id}.json")

    logger.info(f"=== Pipeline Start: {title} ({sport}) ===")

    # Stage 1: Load models
    logger.info("[1/4] Loading models...")
    from model_integration import ModelIntegration
    models = ModelIntegration()
    models.load_all()

    # Stage 2: Extract frames
    logger.info("[2/4] Processing video...")
    from video_processing import VideoProcessor
    processor = VideoProcessor(
        video_path,
        frame_interval=frame_interval,
        progress_callback=lambda p: logger.info(f"  Frame extraction: {p*100:.1f}%"),
    )

    # Stage 3: Feature extraction
    logger.info("[3/4] Extracting features...")
    from feature_extraction import FeatureExtractor
    extractor = FeatureExtractor(models, sport=sport)
    rows = extractor.process_video(processor)
    extractor.save_csv(rows, csv_path)
    logger.info(f"  Features saved: {csv_path}")

    # Stage 4: Temporal analysis + report
    logger.info("[4/4] Temporal analysis & report generation...")
    from temporal_analysis import TemporalAnalyzer
    analyzer = TemporalAnalyzer(csv_path, sport=sport)
    report = analyzer.generate_report(analysis_id=analysis_id, title=title)
    analyzer.save_report(report, report_path)
    logger.info(f"  Report saved: {report_path}")

    logger.info(f"=== Pipeline Complete: score={report['overallScore']} ===")
    return report


def main():
    parser = argparse.ArgumentParser(description="Sports Analysis Pipeline")
    parser.add_argument("--video", required=True, help="Path to input video file")
    parser.add_argument("--sport", required=True, choices=SUPPORTED_SPORTS)
    parser.add_argument("--title", default="Analysis", help="Analysis title")
    parser.add_argument("--id", type=int, default=1, help="Analysis ID")
    parser.add_argument("--output", default="./output", help="Output directory")
    parser.add_argument("--interval", type=int, default=5, help="Frame extraction interval")

    args = parser.parse_args()

    try:
        report = run_full_pipeline(
            video_path=args.video,
            sport=args.sport,
            title=args.title,
            analysis_id=args.id,
            output_dir=args.output,
            frame_interval=args.interval,
        )
        print(json.dumps(report, indent=2))
    except Exception as e:
        logger.error(f"Pipeline failed: {e}", exc_info=True)
        sys.exit(1)


if __name__ == "__main__":
    main()
