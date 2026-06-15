"""
Feature Extraction & Parameter Computation Module
==================================================
Applies detection and pose models to each frame, computes sport-specific
parameters, and outputs a structured CSV with all extracted data.

Output CSV columns:
    frame_number, timestamp, sport, player_id, player_x, player_y,
    player_speed, ball_x, ball_y, ball_confidence,
    keypoint_<name>_x, keypoint_<name>_y, keypoint_<name>_conf, (x17)
    action_label, detection_confidence, shot_angle_elbow,
    shot_angle_knee, shot_angle_shoulder, rally_id, frame_quality_score

Usage:
    from feature_extraction import FeatureExtractor
    from model_integration import ModelIntegration
    from video_processing import VideoProcessor

    models = ModelIntegration()
    models.load_all()

    processor = VideoProcessor("match.mp4", frame_interval=3)
    extractor = FeatureExtractor(models, sport="badminton")

    rows = extractor.process_video(processor)
    extractor.save_csv(rows, "output/features.csv")
"""

import csv
import logging
import math
import numpy as np
import pandas as pd
from pathlib import Path
from typing import Optional
from dataclasses import dataclass, field, asdict

logger = logging.getLogger(__name__)

KEYPOINT_NAMES = [
    "nose", "left_eye", "right_eye", "left_ear", "right_ear",
    "left_shoulder", "right_shoulder", "left_elbow", "right_elbow",
    "left_wrist", "right_wrist", "left_hip", "right_hip",
    "left_knee", "right_knee", "left_ankle", "right_ankle",
]

JOINT_TRIPLETS = {
    "elbow_angle_left": ("left_shoulder", "left_elbow", "left_wrist"),
    "elbow_angle_right": ("right_shoulder", "right_elbow", "right_wrist"),
    "knee_angle_left": ("left_hip", "left_knee", "left_ankle"),
    "knee_angle_right": ("right_hip", "right_knee", "right_ankle"),
    "shoulder_angle_left": ("left_elbow", "left_shoulder", "left_hip"),
    "shoulder_angle_right": ("right_elbow", "right_shoulder", "right_hip"),
}


@dataclass
class FrameRow:
    frame_number: int = 0
    timestamp: float = 0.0
    sport: str = ""
    player_id: int = 0
    player_x: float = 0.0
    player_y: float = 0.0
    player_speed: float = 0.0
    ball_x: Optional[float] = None
    ball_y: Optional[float] = None
    ball_confidence: Optional[float] = None
    action_label: str = ""
    detection_confidence: float = 0.0
    rally_id: int = 0
    frame_quality_score: float = 0.0
    # Joint angles (computed)
    elbow_angle_left: Optional[float] = None
    elbow_angle_right: Optional[float] = None
    knee_angle_left: Optional[float] = None
    knee_angle_right: Optional[float] = None
    shoulder_angle_left: Optional[float] = None
    shoulder_angle_right: Optional[float] = None
    # All keypoints flattened (17 x 3 = 51 columns)
    keypoints: dict = field(default_factory=dict)


def angle_between_points(a, b, c) -> Optional[float]:
    """Compute angle at point b formed by vectors b->a and b->c (degrees)."""
    try:
        ba = np.array(a) - np.array(b)
        bc = np.array(c) - np.array(b)
        cos_angle = np.dot(ba, bc) / (np.linalg.norm(ba) * np.linalg.norm(bc) + 1e-8)
        return float(math.degrees(math.acos(np.clip(cos_angle, -1.0, 1.0))))
    except Exception:
        return None


class FeatureExtractor:
    """
    Extracts per-frame features using pose and detection models.
    Computes derived metrics like speed (frame-to-frame delta) and joint angles.
    """

    def __init__(self, models, sport: str):
        self.models = models
        self.sport = sport
        self._prev_positions: dict[int, tuple[float, float]] = {}
        self._rally_id = 1
        self._frames_since_ball = 0

    def _compute_joint_angles(self, keypoints_dict: dict) -> dict:
        angles = {}
        for angle_name, (a_name, b_name, c_name) in JOINT_TRIPLETS.items():
            a = keypoints_dict.get(a_name)
            b = keypoints_dict.get(b_name)
            c = keypoints_dict.get(c_name)
            if a and b and c and all(v > 0.3 for v in [a[2], b[2], c[2]]):
                angles[angle_name] = angle_between_points(
                    (a[0], a[1]), (b[0], b[1]), (c[0], c[1])
                )
            else:
                angles[angle_name] = None
        return angles

    def _compute_speed(self, player_id: int, x: float, y: float, fps: float = 30.0) -> float:
        if player_id in self._prev_positions:
            px, py = self._prev_positions[player_id]
            dist = math.sqrt((x - px) ** 2 + (y - py) ** 2)
            speed = dist * fps  # normalized units/sec
        else:
            speed = 0.0
        self._prev_positions[player_id] = (x, y)
        return speed

    def process_frame(self, frame_data, fps: float = 30.0) -> list[FrameRow]:
        """Process a single frame and return list of FrameRow (one per player)."""
        rows = []
        frame = frame_data.frame

        # Pose inference
        try:
            pose_results = self.models.infer_pose(frame)
        except Exception as e:
            logger.warning(f"Pose inference failed on frame {frame_data.frame_number}: {e}")
            pose_results = []

        # Object detection
        try:
            obj_results = self.models.infer_objects(frame, self.sport)
        except Exception as e:
            logger.warning(f"Object detection failed on frame {frame_data.frame_number}: {e}")
            obj_results = []

        # Find ball/shuttlecock
        ball = next((o for o in obj_results if o["class"] in ["sports ball", "shuttlecock"]), None)
        ball_x = ball["bbox"][0] if ball else None
        ball_y = ball["bbox"][1] if ball else None
        ball_conf = ball["confidence"] if ball else None

        # Frame quality (average keypoint confidence)
        avg_conf = 0.0
        if pose_results:
            all_confs = [kp["confidence"] for p in pose_results for kp in p["keypoints"]]
            avg_conf = sum(all_confs) / len(all_confs) if all_confs else 0.0

        for player_id, person in enumerate(pose_results):
            kps = {KEYPOINT_NAMES[i]: (kp["x"], kp["y"], kp["confidence"]) for i, kp in enumerate(person["keypoints"]) if i < len(KEYPOINT_NAMES)}
            angles = self._compute_joint_angles(kps)

            # Player centroid from hip keypoints
            hip_pts = [kps.get("left_hip"), kps.get("right_hip")]
            valid_hips = [p for p in hip_pts if p and p[2] > 0.3]
            if valid_hips:
                px = sum(p[0] for p in valid_hips) / len(valid_hips)
                py = sum(p[1] for p in valid_hips) / len(valid_hips)
            else:
                px, py = 0.5, 0.5

            speed = self._compute_speed(player_id, px, py, fps)

            row = FrameRow(
                frame_number=frame_data.frame_number,
                timestamp=frame_data.timestamp,
                sport=self.sport,
                player_id=player_id,
                player_x=round(px, 4),
                player_y=round(py, 4),
                player_speed=round(speed, 4),
                ball_x=round(ball_x, 4) if ball_x is not None else None,
                ball_y=round(ball_y, 4) if ball_y is not None else None,
                ball_confidence=round(ball_conf, 4) if ball_conf is not None else None,
                action_label="",
                detection_confidence=round(avg_conf, 4),
                rally_id=self._rally_id,
                frame_quality_score=round(avg_conf, 4),
                keypoints=kps,
                **angles,
            )
            rows.append(row)

        return rows

    def process_video(self, processor) -> list[FrameRow]:
        """Process all frames in a VideoProcessor and return all rows."""
        info = processor.get_info()
        all_rows = []
        for fd in processor.extract_frames():
            rows = self.process_frame(fd, fps=info.fps)
            all_rows.extend(rows)
        logger.info(f"Extracted {len(all_rows)} feature rows from {processor.video_path.name}")
        return all_rows

    def save_csv(self, rows: list[FrameRow], output_path: str) -> str:
        """Flatten rows (including keypoints) and save to CSV."""
        records = []
        for row in rows:
            r = {
                "frame_number": row.frame_number,
                "timestamp": row.timestamp,
                "sport": row.sport,
                "player_id": row.player_id,
                "player_x": row.player_x,
                "player_y": row.player_y,
                "player_speed": row.player_speed,
                "ball_x": row.ball_x,
                "ball_y": row.ball_y,
                "ball_confidence": row.ball_confidence,
                "action_label": row.action_label,
                "detection_confidence": row.detection_confidence,
                "rally_id": row.rally_id,
                "frame_quality_score": row.frame_quality_score,
                "elbow_angle_left": row.elbow_angle_left,
                "elbow_angle_right": row.elbow_angle_right,
                "knee_angle_left": row.knee_angle_left,
                "knee_angle_right": row.knee_angle_right,
                "shoulder_angle_left": row.shoulder_angle_left,
                "shoulder_angle_right": row.shoulder_angle_right,
            }
            for kp_name in KEYPOINT_NAMES:
                kp = row.keypoints.get(kp_name)
                r[f"{kp_name}_x"] = kp[0] if kp else None
                r[f"{kp_name}_y"] = kp[1] if kp else None
                r[f"{kp_name}_conf"] = kp[2] if kp else None
            records.append(r)

        df = pd.DataFrame(records)
        Path(output_path).parent.mkdir(parents=True, exist_ok=True)
        df.to_csv(output_path, index=False)
        logger.info(f"Saved feature CSV: {output_path} ({len(df)} rows, {len(df.columns)} columns)")
        return output_path
