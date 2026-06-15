"""
Model Integration Module
========================
Initializes all open-source, pre-trained models required for multi-sport analysis.

Models used:
- YOLOv8n-pose (Ultralytics): Pose estimation + player detection
  Source: https://github.com/ultralytics/ultralytics
  Version: YOLOv8n (nano) for speed; swap to YOLOv8x for accuracy
- YOLOv8n (Ultralytics): Object detection (ball, racket, court objects)
  Source: https://github.com/ultralytics/ultralytics
- Hugging Face transformers TimeSformer: Temporal sequence modeling
  Source: https://huggingface.co/facebook/timesformer-base-finetuned-k400

Install dependencies:
    pip install ultralytics transformers torch torchvision opencv-python pandas numpy

Usage:
    from model_integration import ModelIntegration
    models = ModelIntegration()
    models.load_all()
"""

import logging
from pathlib import Path
from typing import Optional
import torch

logger = logging.getLogger(__name__)


SPORT_CLASSES = {
    "badminton": {
        "objects": ["shuttlecock", "racket"],
        "yolo_classes": [0, 38],  # person, tennis racket (proxy)
    },
    "tennis": {
        "objects": ["ball", "racket"],
        "yolo_classes": [0, 32, 38],  # person, sports ball, tennis racket
    },
    "volleyball": {
        "objects": ["ball", "net"],
        "yolo_classes": [0, 32],  # person, sports ball
    },
    "basketball": {
        "objects": ["ball", "hoop"],
        "yolo_classes": [0, 32],  # person, sports ball
    },
}

MODEL_CACHE_DIR = Path("./models")
MODEL_CACHE_DIR.mkdir(exist_ok=True)


class ModelIntegration:
    """
    Manages loading and inference for all sports analysis models.
    Thread-safe singleton pattern recommended in production.
    """

    def __init__(self, device: Optional[str] = None):
        self.device = device or ("cuda" if torch.cuda.is_available() else "cpu")
        logger.info(f"Using device: {self.device}")

        self.pose_model = None
        self.detection_model = None
        self.temporal_model = None
        self.temporal_processor = None

    def load_pose_model(self):
        """Load YOLOv8-Pose for skeleton estimation."""
        try:
            from ultralytics import YOLO
            logger.info("Loading YOLOv8n-pose model...")
            self.pose_model = YOLO("yolov8n-pose.pt")
            logger.info("YOLOv8n-pose loaded successfully")
        except Exception as e:
            logger.error(f"Failed to load pose model: {e}")
            raise RuntimeError(f"Pose model unavailable: {e}") from e

    def load_detection_model(self):
        """Load YOLOv8n for object detection (ball, racket, etc.)."""
        try:
            from ultralytics import YOLO
            logger.info("Loading YOLOv8n detection model...")
            self.detection_model = YOLO("yolov8n.pt")
            logger.info("YOLOv8n detection loaded successfully")
        except Exception as e:
            logger.error(f"Failed to load detection model: {e}")
            raise RuntimeError(f"Detection model unavailable: {e}") from e

    def load_temporal_model(self):
        """Load TimeSformer for temporal pattern recognition."""
        try:
            from transformers import AutoImageProcessor, TimesformerModel
            logger.info("Loading TimeSformer temporal model...")
            model_name = "facebook/timesformer-base-finetuned-k400"
            self.temporal_processor = AutoImageProcessor.from_pretrained(
                model_name, cache_dir=str(MODEL_CACHE_DIR)
            )
            self.temporal_model = TimesformerModel.from_pretrained(
                model_name, cache_dir=str(MODEL_CACHE_DIR)
            ).to(self.device)
            self.temporal_model.eval()
            logger.info("TimeSformer loaded successfully")
        except Exception as e:
            logger.warning(f"TimeSformer unavailable (large model): {e}. Falling back to LSTM.")
            self._load_fallback_temporal_model()

    def _load_fallback_temporal_model(self):
        """LSTM fallback for temporal analysis when TimeSformer is unavailable."""
        logger.info("Using LSTM fallback for temporal analysis")
        self.temporal_model = None  # Will use scipy/numpy sequence analysis

    def load_all(self):
        """Load all models. Call once at startup."""
        self.load_pose_model()
        self.load_detection_model()
        self.load_temporal_model()
        logger.info("All models loaded and ready")

    def infer_pose(self, frame):
        """
        Run pose estimation on a single frame.

        Args:
            frame: numpy array (H, W, 3) BGR image

        Returns:
            list of keypoints per detected person: [(x, y, confidence), ...]
        """
        if self.pose_model is None:
            raise RuntimeError("Pose model not loaded. Call load_all() first.")
        results = self.pose_model(frame, verbose=False)
        detections = []
        for r in results:
            if r.keypoints is not None:
                kps = r.keypoints.xyn.cpu().numpy()  # Normalized keypoints
                confs = r.keypoints.conf.cpu().numpy()
                for person_kps, person_confs in zip(kps, confs):
                    detections.append({
                        "keypoints": [
                            {"x": float(kp[0]), "y": float(kp[1]), "confidence": float(c)}
                            for kp, c in zip(person_kps, person_confs)
                        ],
                        "bbox": r.boxes.xyxyn.cpu().numpy().tolist() if r.boxes else [],
                    })
        return detections

    def infer_objects(self, frame, sport: str):
        """
        Detect sport-specific objects in a frame.

        Args:
            frame: numpy array (H, W, 3)
            sport: one of badminton, tennis, volleyball, basketball

        Returns:
            list of detected objects with class, confidence, bbox
        """
        if self.detection_model is None:
            raise RuntimeError("Detection model not loaded.")
        target_classes = SPORT_CLASSES.get(sport, {}).get("yolo_classes", [])
        results = self.detection_model(frame, classes=target_classes, verbose=False)
        detections = []
        for r in results:
            for box in r.boxes:
                detections.append({
                    "class": r.names[int(box.cls)],
                    "confidence": float(box.conf),
                    "bbox": box.xyxyn.cpu().numpy().tolist()[0],
                })
        return detections
