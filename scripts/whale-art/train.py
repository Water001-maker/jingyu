"""Fit the CPU portrait decoder to realset*.json batches from drawWhales.

Usage: python train.py <batch-directory> <destination.json>  (PyTorch, NumPy)
Training only. No sample pixels or sample embeddings are exported.
"""
import base64
import json
import sys
import zlib
from pathlib import Path

import torch
from torch import nn

ALPHABET = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_"
WIDTH, HEIGHT, CHANNELS = 64, 48, 7


def channel(hex_color):
    r, g, b = bytes.fromhex(hex_color)
    if min(r, g, b) > 190:
        return 5
    if r > 210 and max(g, b) < 190:
        return 6
    if max(r, g, b) < 124:
        return 1
    if r > 84 and g > 162 and b > 202:
        return 4
    return 2 if max(r, g, b) < 207 else 3


def labels(art):
    kind, version, w, h, palette, pixels = art.split(":")
    if (kind, version, int(w), int(h)) != ("whale", "art1", WIDTH, HEIGHT):
        raise ValueError("Unexpected sample dimensions")
    slots = [0] + [channel(palette[i:i+6]) for i in range(6, len(palette), 6)]
    return [slots[ALPHABET.index(ch)] for ch in pixels]


def export_layer(layer):
    weights = torch.cat((layer.weight.detach(), layer.bias.detach()[:, None]), dim=1)
    scale = weights.abs().max().item() / 127
    raw = (weights / scale).round().to(torch.int8).numpy().tobytes()
    return dict(inputs=layer.in_features, outputs=layer.out_features, scale=scale,
                data=base64.b64encode(zlib.compress(raw, 9)).decode("ascii"))


def train(source, destination):
    torch.set_num_threads(4)
    torch.manual_seed(173)
    targets = torch.tensor([labels(art) for path in sorted(source.glob("realset[0-9]*.json"))
                            for art in json.loads(path.read_text(encoding="utf-8"))])
    # Learn one latent distribution per full sprite. Gaussian noise keeps
    # interpolated samples coherent. Only the shared decoder is shipped.
    encoded = nn.functional.one_hot(targets, CHANNELS).float().flatten(1)
    vectors, _, _ = torch.pca_lowrank(encoded, q=6)
    latent = nn.Parameter(vectors * len(targets)**0.5)
    decoder = nn.Sequential(nn.Linear(6, 32), nn.Tanh(), nn.Linear(32, 12),
                            nn.Tanh(), nn.Linear(12, WIDTH * HEIGHT * CHANNELS))
    optimizer = torch.optim.Adam([latent, *decoder.parameters()], lr=0.022)
    loss_fn = nn.CrossEntropyLoss(weight=torch.tensor([0.55, 1., 1., 1., 1.8, 1., 3.]))
    for step in range(850):
        batch = torch.randint(len(targets), (24,))
        z = latent[batch] + torch.randn(24, 6) * 0.12
        logits = decoder(z).view(-1, CHANNELS)
        center = latent.mean(dim=0).square().mean()
        spread = (latent.std(dim=0) - 1).square().mean()
        loss = loss_fn(logits, targets[batch].flatten()) + 0.1 * (center + spread)
        optimizer.zero_grad()
        loss.backward()
        optimizer.step()
        if step % 100 == 0:
            print(step, round(loss.item(), 5), round(latent.detach().std().item(), 3))
    layers = [export_layer(layer) for layer in decoder if isinstance(layer, nn.Linear)]
    destination.write_bytes((json.dumps(layers, separators=(",", ":")) + "\n").encode("utf-8"))


if __name__ == "__main__":
    train(Path(sys.argv[1]), Path(sys.argv[2]))
