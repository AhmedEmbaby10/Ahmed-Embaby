"""Convert Keras MobileNetV2 (alpha 0.5) to a TF.js layers model.

Run once in a scratch venv, never at app runtime:

    python3.11 -m venv /tmp/noor-venv
    /tmp/noor-venv/bin/pip install tensorflow-cpu==2.15.1 tensorflowjs==4.17.0
    /tmp/noor-venv/bin/python scripts/convert_model.py

The ImageNet weights come from storage.googleapis.com/tensorflow/keras-applications.
The output in public/models/mobilenet_v2_050/ is committed and ships in the app.
"""

from pathlib import Path

import tensorflow as tf
import tensorflowjs as tfjs

OUT_DIR = Path(__file__).resolve().parent.parent / "public" / "models" / "mobilenet_v2_050"


def main() -> None:
    model = tf.keras.applications.MobileNetV2(
        alpha=0.5,
        input_shape=(224, 224, 3),
        include_top=False,
        pooling="avg",
        weights="imagenet",
    )
    OUT_DIR.mkdir(parents=True, exist_ok=True)
    tfjs.converters.save_keras_model(model, str(OUT_DIR))
    print("output shape:", model.output_shape)
    print("saved to:", OUT_DIR)


if __name__ == "__main__":
    main()
