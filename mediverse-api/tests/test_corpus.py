import unittest

from mediverse_api.corpus import embed, generate_corpus, search_documents, similarity


class CorpusTests(unittest.TestCase):
    def test_corpus_size_and_ids(self):
        patients, docs = generate_corpus()
        self.assertEqual(len(patients), 50)
        self.assertEqual(len(docs), 500)
        self.assertEqual(len({d['id'] for d in docs}), 500)
        self.assertEqual({d['patient_id'] for d in docs}, {p['id'] for p in patients})

    def test_embedding(self):
        self.assertEqual(embed(''), [0.0] * 128)
        self.assertAlmostEqual(similarity(embed('asthma'), embed('asthma')), 1)
        self.assertEqual(embed('ASTHMA'), embed('asthma'))
        self.assertEqual(embed('high blood pressure'), embed('hypertension'))

    def test_search_is_scoped(self):
        _, docs = generate_corpus()
        results = search_documents('asthma', docs, 3, 'synthetic-000')
        self.assertEqual(len(results), 3)
        self.assertTrue(all(d['patient_id'] == 'synthetic-000' for d in results))
        self.assertEqual(search_documents('asthma', docs, 3, 'missing'), [])

    def test_invalid_search(self):
        for query, limit in [('', 1), ('  ', 1), ('test', 0), ('test', 51)]:
            with self.assertRaises(ValueError):
                search_documents(query, [], limit)


if __name__ == '__main__':
    unittest.main()
