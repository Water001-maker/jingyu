"""Fit the small browser pixel decoder (NumPy only, no user data).
Run python3 scripts/whale-art/train-classic.py to rebuild app/classic-weights.json.
"""
import json
from pathlib import Path

import numpy as np

app = Path(__file__).resolve().parents[2] / 'app'
rng = np.random.default_rng(81217)


def fit(n, inputs, hidden, draw):
    # Extreme learning machine. Fit the output layer by ridge regression on
    # signed distance / pigment fields. Each column gets its own int8 scale.
    z = rng.uniform(-1, 1, (n, inputs))
    w = rng.normal(0, .85, (inputs + 1, hidden))
    h = np.tanh(np.c_[z, np.ones(n)] @ w)
    h = np.c_[h, np.ones(n)]
    solve = np.linalg.solve(h.T @ h + .12 * np.eye(hidden + 1), h.T)
    weights = np.concatenate([solve @ field.reshape(n, -1) for field in draw(z.T[:, :, None, None])], axis=1)
    scale = np.maximum(np.max(abs(weights), axis=0), 1e-6) / 127
    import base64
    return dict(hidden=w.round(6).tolist(), scale=scale.round(7).tolist(),
                output=base64.b64encode(np.rint(weights.T / scale[:, None]).astype('i1').tobytes()).decode())


def whale(z):
    girth, length, forehead, bend, angle, lift, breadth, taper = z
    y, x = np.mgrid[0:26, 0:32]
    # Squared snout, arched back and continuous peduncle.
    dx = (x-10.7) / np.where(x < 11, 9.55, 10 + 1.5*length)
    dy = (y-15.5-.8*bend*dx) / (7.1 + .95*girth)
    body = 4*(1-np.abs(dx)**(2.4+.6*forehead)-dy**2)
    tx, ty = 24.8 + .65*length, 12 + 2.4*lift
    for t in np.linspace(0, 1, 18):
        u = 1-t
        px = 15*u*u + tx*(1-u*u)
        py = 16*u*u + 2*t*u*(23 + 2*bend) + t*t*ty
        body = np.maximum(body, 1.7+3.5*u*u+.32*taper-np.hypot(x-px, y-py))
    for sign in [-1, 1]:
        for t in np.linspace(0, 1, 11):
            px = tx + sign*(4.15+.35*breadth)*t
            py = ty - (3.45 + sign*1.5*angle + .65*taper)*(1-(1-t)**1.6)
            r = 1.45 + .6*breadth + .93*np.sin(t*np.pi) - (.7+.6*taper)*t
            body = np.maximum(body, r-np.hypot(x-px, y-py))
    yield np.clip(body, -3, 3)


def motifs(z):
    # Learn separate occupancy and colour fields for each family from
    # subpixel shifts, flares, aspect changes and bends of the original art.
    wide, tall, tilt, flare, curl = z
    source = (app / 'whale-sprite.ts').read_text()
    for key, width, height in [('hats', 13, 8), ('markings', 9, 7)]:
        data = source.split('const '+key+' = ')[1].split('\n]')[0] + ']'
        import re
        for rows in json.loads(re.sub(r',\s*]', ']', data)):
            y, x = np.mgrid[0:height, 0:width]
            x = x - width//2
            y = height-1-y
            sx = x / (1+.18*wide+.15*flare*(y/height-.5)) + tilt*y*.2
            sy = y / (1+.23*tall) + curl*(x/(width//2))**2*1.5
            ix = np.rint(sx + (len(rows[0])-1)/2).astype(int)
            iy = np.rint(len(rows)-1-sy).astype(int)
            glyph = np.array([list(row) for row in rows])
            sampled = glyph[iy.clip(0,len(rows)-1),ix.clip(0,len(rows[0])-1)]
            sampled[(ix<0)|(ix>=len(rows[0]))|(iy<0)|(iy>=len(rows))] = '.'
            yield (sampled != '.').astype(float)
            yield np.isin(sampled, list('WPLCH')).astype(float) - np.isin(sampled, list('DSOG')).astype(float)


result = dict(body=fit(2400, 8, 96, whale), symbols=fit(1200, 5, 30, motifs))
(app/'classic-weights.json').write_text(json.dumps(result, separators=(',', ':'))+'\n')
