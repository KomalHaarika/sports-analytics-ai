"""
Video Processing & Frame Extraction Module
==========================================
Accepts video file input and extracts frames at configurable intervals.
Handles variable frame rates, resolutions, and provides progress tracking.

Usage:
    from video_processing import VideoProcessor
    processor = VideoProcessor("match.mp4", frame_interval=5)
    for frame_data in processor.extract_frames():
        # frame_data: {"frame_number": int, "timestamp": float, "frame": np.ndarray}
        process(frame_data)
"""

import cv2
import logging
import numpy as np
from pathlib import Path
from typing import Iterator, Optional, Callable
from dataclasses import dataclass

logger = logging.getLogger(__name__)


@dataclass
class FrameData:
    frame_number: int
    timestamp: float       # seconds from start
    frame: np.ndarray      # BGR image (H, W, 3)
    width: int
    height: int


@dataclass
class VideoInfo:
    path: str
    fps: float
    total_frames: int
    duration: float        # seconds
    width: int
    height: int
    codec: str


SUPPORTED_FORMATS = {".mp4", ".avi", ".mov", ".mkv", ".webm", ".flv"}


class VideoProcessor:
    """
    Processes a video file and yields frames for downstream analysis.

    Args:
        video_path: Path to the input video file
        frame_interval: Extract every N frames (default 5 = ~6fps from 30fps source)
        max_frames: Optional cap on total frames extracted (None = all)
        resize: Optional (width, height) tuple to resize frames
        progress_callback: Optional callable(progress: float) for progress tracking
    """

    def __init__(
        self,
        video_path: str,
        frame_interval: int = 5,
        max_frames: Optional[int] = None,
        resize: Optional[tuple] = None,
        progress_callback: Optional[Callable[[float], None]] = None,
    ):
        self.video_path = Path(video_path)
        self.frame_interval = max(1, frame_interval)
        self.max_frames = max_frames
        self.resize = resize
        self.progress_callback = progress_callback
        self._cap: Optional[cv2.VideoCapture] = None
        self._info: Optional[VideoInfo] = None

    def get_info(self) -> VideoInfo:
        """Read video metadata without extracting frames."""
        if self._info:
            return self._info

        if not self.video_path.exists():
            raise FileNotFoundError(f"Video file not found: {self.video_path}")

        ext = self.video_path.suffix.lower()
        if ext not in SUPPORTED_FORMATS:
            raise ValueError(f"Unsupported format: {ext}. Supported: {SUPPORTED_FORMATS}")

        cap = cv2.VideoCapture(str(self.video_path))
        if not cap.isOpened():
            raise RuntimeError(f"Could not open video: {self.video_path}")

        fps = cap.get(cv2.CAP_PROP_FPS) or 30.0
        total_frames = int(cap.get(cv2.CAP_PROP_FRAME_COUNT))
        width = int(cap.get(cv2.CAP_PROP_FRAME_WIDTH))
        height = int(cap.get(cv2.CAP_PROP_FRAME_HEIGHT))
        codec_int = int(cap.get(cv2.CAP_PROP_FOURCC))
        codec = "".join([chr((codec_int >> 8 * i) & 0xFF) for i in range(4)])
        cap.release()

        self._info = VideoInfo(
            path=str(self.video_path),
            fps=fps,
            total_frames=total_frames,
            duration=total_frames / fps if fps > 0 else 0,
            width=width,
            height=height,
            codec=codec,
        )
        logger.info(
            f"Video info: {self._info.width}x{self._info.height} @ {self._info.fps:.1f}fps "
            f"| {self._info.total_frames} frames | {self._info.duration:.1f}s"
        )
        return self._info

    def extract_frames(self) -> Iterator[FrameData]:
        """
        Generator that yields FrameData objects at the configured interval.
        Handles progress tracking and optional resizing.
        """
        info = self.get_info()
        cap = cv2.VideoCapture(str(self.video_path))

        if not cap.isOpened():
            raise RuntimeError(f"Failed to open video: {self.video_path}")

        extracted = 0
        frame_number = 0

        try:
            while True:
                ret, frame = cap.read()
                if not ret:
                    break

                if frame_number % self.frame_interval == 0:
                    if self.resize:
                        frame = cv2.resize(frame, self.resize, interpolation=cv2.INTER_LINEAR)

                    timestamp = frame_number / info.fps

                    yield FrameData(
                        frame_number=frame_number,
                        timestamp=timestamp,
                        frame=frame,
                        width=frame.shape[1],
                        height=frame.shape[0],
                    )

                    extracted += 1
                    if self.max_frames and extracted >= self.max_frames:
                        logger.info(f"Reached max_frames limit: {self.max_frames}")
                        break

                    if self.progress_callback and info.total_frames > 0:
                        progress = min(1.0, frame_number / info.total_frames)
                        self.progress_callback(progress)

                frame_number += 1

        finally:
            cap.release()

        logger.info(f"Extracted {extracted} frames from {self.video_path.name}")

    def extract_to_list(self) -> list[FrameData]:
        """Extract all frames into memory (use with caution for long videos)."""
        return list(self.extract_frames())

    def save_frames(self, output_dir: str, format: str = "jpg") -> list[str]:
        """Save extracted frames to disk and return file paths."""
        out = Path(output_dir)
        out.mkdir(parents=True, exist_ok=True)
        paths = []
        for fd in self.extract_frames():
            filename = out / f"frame_{fd.frame_number:06d}.{format}"
            cv2.imwrite(str(filename), fd.frame)
            paths.append(str(filename))
        return paths
