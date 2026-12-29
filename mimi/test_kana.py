"""Tests for MIMI's phonetic hiragana rendering."""

import unittest

from mimi_phones import PHONES
from mimi_phones.kana import reading


class ReadingTest(unittest.TestCase):
    def test_phonetic_spelling(self):
        self.assertEqual(reading("a i u e o".split()), "あいうえお")
        self.assertEqual(reading("k o N n i ch i w a".split()), "こんにちわ")
        self.assertEqual(reading("g a cl k o o".split()), "がっこお")
        self.assertEqual(reading("k y a".split()), "�や")
        self.assertEqual(reading("ky a".split()), "きゃ")

    def test_devoiced_vowels(self):
        self.assertEqual(reading("I U s U sh I d e s U".split()), "いうすしです")
        self.assertEqual(reading("ch I ky U f U".split()), "ちきゅふ")

    def test_glides_and_loanwords(self):
        self.assertEqual(reading("ry o ky u gy a ny u".split()), "りょきゅぎゃにゅ")
        self.assertEqual(reading("sh e j e ch e ts a f o v i".split()), "しぇじぇちぇつぁふぉゔぃ")
        self.assertEqual(reading("t i t u d i d u".split()), "てぃとぅでぃどぅ")
        self.assertEqual(reading("kw a gw a ty u dy u fy u".split()), "くぁぐぁてゅでゅふゅ")

    def test_silence(self):
        self.assertEqual(reading([]), "")
        self.assertEqual(reading("_ sil pau sp".split()), "")
        self.assertEqual(reading("_ k a _ N _ cl _".split()), "かんっ")
        self.assertEqual(reading("k _ a".split()), "�あ")

    def test_invalid_sequences_retain_each_error(self):
        self.assertEqual(reading("k k s t a b".split()), "�" * 3 + "た�")
        self.assertEqual(reading("p cl r N".split()), "�っ�ん")
        self.assertEqual(reading("ky I w u".split()), "�い�う")
        self.assertEqual(reading("?? k A x i".split()), "�" * 4 + "い")

    def test_each_consonant_has_a_rendering_and_a_visible_fallback(self):
        for onset in PHONES.difference("a i u e o I U N cl".split()):
            with self.subTest(onset=onset):
                self.assertEqual(reading([onset]), "�")
                self.assertNotIn("�", reading([onset, "a"]))
