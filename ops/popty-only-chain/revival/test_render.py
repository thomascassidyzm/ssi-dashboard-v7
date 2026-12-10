"""Offline checks that the comparison does not lose or misorder course material."""
import json
import unittest
from render import ROOT, COURSES, clean, render


class ComparisonTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.page, cls.counts, cls.audio = render()

    def test_all_seed_baskets_and_phrases_are_present(self):
        for n in range(1,31):
            section = self.page.split(f'## Seed {n}\n',1)[1].split('\n## Seed ',1)[0]
            for course in COURSES:
                seed=json.loads((ROOT/'snapshots'/f'{course}.S{n:04d}.json').read_text())
                for text in seed['seed_pair'].values():
                    self.assertIn(clean(text),section)
                for lid,b in seed['baskets'].items():
                    self.assertIn(f'**LEGO {lid}**',section)
                    for row in [b['lego']]+b['practice_phrases']:
                        self.assertIn(clean(row['known']),section)
                        self.assertIn(clean(row['target']),section)

    def test_content_counts_and_order(self):
        self.assertEqual(self.counts[COURSES[0]], {'seeds':30,'baskets':91,'phrases':877})
        self.assertEqual(self.counts[COURSES[1]], {'seeds':30,'baskets':64,'phrases':648})
        section=self.page.split('## Seed 1\n',1)[1].split('\n## Seed 2\n',1)[0]
        positions=[section.index(f'**LEGO S0001L{n:02d}**') for n in range(1,6)]
        self.assertEqual(positions,sorted(positions))

    def test_audio_is_exact_text_and_has_no_expiring_query(self):
        self.assertNotIn((COURSES[1],'target1','Unrendered test sentence'),self.audio)
        self.assertTrue(all('?' not in u for u in self.audio.values()))
        self.assertIn(self.audio[(COURSES[1],'target1',"I don't know.")],self.page)


if __name__=='__main__':
    unittest.main()
