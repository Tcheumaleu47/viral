import torch
from kokoro import KPipeline
import soundfile as sf

print("Chargement du moteur vocal...")

pipeline = KPipeline(lang_code="f")

text = "Bonjour et bienvenue sur KreaViral. Aujourd'hui, nous allons découvrir une histoire incroyable."

print("Génération de la voix...")

generator = pipeline(
    text,
    voice="am_michael",
    speed=1
)

for i, (gs, ps, audio) in enumerate(generator):
    sf.write("test_voice.wav", audio, 24000)
    print("Audio généré : test_voice.wav")

print("Terminé !")
