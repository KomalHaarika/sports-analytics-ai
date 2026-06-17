import gradio as gr
import cv2
import tempfile
import os

from pipeline.model_integration import ModelIntegration


# Load models once at startup
models = ModelIntegration()
models.load_all()


def analyze_video(video_path, sport):

    if video_path is None:
        return "Please upload a video."

    try:

        cap = cv2.VideoCapture(video_path)

        ret, frame = cap.read()

        cap.release()

        if not ret:
            return "Could not read video."

        # Player detection
        players = models.detect_players(frame)

        # Sport-specific detection
        sport_objects = models.detect_sport_objects(
            frame,
            sport.lower()
        )

        result = f"""
Sports Analytics AI Report

Sport: {sport}

Players Detected: {len(players)}

Objects Detected: {len(sport_objects)}

Player Detections:
{players[:5]}

Sport Object Detections:
{sport_objects[:5]}
"""

        return result

    except Exception as e:
        return f"Error: {str(e)}"


demo = gr.Interface(
    fn=analyze_video,
    inputs=[
        gr.Video(label="Upload Sports Video"),
        gr.Dropdown(
            choices=[
                "basketball",
                "volleyball",
                "tennis",
                "badminton"
            ],
            value="basketball",
            label="Select Sport"
        )
    ],
    outputs=gr.Textbox(
        label="Analysis Report",
        lines=20
    ),
    title="🏆 Sports Analytics AI",
    description="""
Upload a sports video and analyze it using your trained YOLO models.

Supported Sports:
• Basketball
• Volleyball
• Tennis
• Badminton
"""
)

if __name__ == "__main__":
    demo.launch()