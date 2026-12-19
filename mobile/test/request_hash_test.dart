import 'package:battend_staff/src/clock/integrity_service.dart';
import 'package:flutter_test/flutter_test.dart';

// Expected values computed with the server's own definition:
// createHash('sha256').update(challenge, 'utf8').digest('base64url')
void main() {
  group('playIntegrityRequestHash', () {
    test('matches the server for an ASCII value', () {
      expect(
        playIntegrityRequestHash('abc'),
        'ungWv48Bz-pBQUDeXa4iI7ADYaOWF3qctBD_YfIAFa0',
      );
    });

    test('matches the server for a base64url challenge', () {
      expect(
        playIntegrityRequestHash('tq8Yc0mG3cVnX9ZtQ2wR1yLkP4sJ7hDf_aBcDeFgHiJ'),
        'h5lNQV1IkMP9cwxevNetrhRwvGzb4y1SpV1_yqxH62Q',
      );
    });

    test('hashes UTF-8 bytes, not UTF-16 code units', () {
      expect(
        playIntegrityRequestHash('تحدي-عربي-٢٠٢٦'),
        'N4CdZCO222MS28-UqULxDtANUuP2wRjymc3o6HChV0c',
      );
    });

    test('is base64url without padding', () {
      final hash = playIntegrityRequestHash('any challenge value');
      expect(hash.length, 43);
      expect(hash, isNot(contains('=')));
      expect(hash, isNot(contains('+')));
      expect(hash, isNot(contains('/')));
    });
  });
}
