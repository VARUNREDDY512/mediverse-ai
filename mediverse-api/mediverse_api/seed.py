import os

from .pgvector_store import initialize

if __name__ == '__main__':
    print(f'Indexed {initialize(os.environ["MEDIVERSE_DATABASE_URL"])} synthetic documents')
