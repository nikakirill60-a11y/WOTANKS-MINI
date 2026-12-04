"""Adapter for the 28 Polish viewers (polish-tank-viewers-28.zip). Data only; never runs their scripts.

Serials 001–028 are contiguous. Geometry is WG's, mirrored by unicum-gg/wot.models; the viewers'
template sourceUrl (tanks.models.blitzkit.app/undefined) is a placeholder, so credit the real path.
Catalogue IDs follow the archive serial: PL-001 … PL-028, files polish-001.mesh.js / polish-001.webp.
"""
ARCHIVE = 'polish-tank-viewers-28.zip'


def prepare(data):
    serial = data['id'][3:]
    assert data['id'] == 'PL-' + serial and serial.isdigit() and len(serial) == 3, data['id']
    return 'polish-' + serial
