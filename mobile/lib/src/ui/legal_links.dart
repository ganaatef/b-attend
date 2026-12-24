import 'package:material_ui/material_ui.dart';
import 'package:url_launcher/url_launcher.dart';

import '../../l10n/app_localizations.dart';
import 'app_scope.dart';

/// Public privacy information is available even before employee sign-in.
class LegalLinks extends StatelessWidget {
  const LegalLinks({super.key});

  Future<void> _open(BuildContext context, String path) async {
    final l = AppLocalizations.of(context);
    final messenger = ScaffoldMessenger.of(context);
    final base = AppScope.of(context).api.client.baseUrl;
    try {
      final opened = await launchUrl(
        Uri.parse(base).resolve(path),
        mode: LaunchMode.externalApplication,
        webOnlyWindowName: '_blank',
      );
      if (!opened) throw const FormatException('launch');
    } on Object {
      messenger.showSnackBar(SnackBar(content: Text(l.legalLinkFailed)));
    }
  }

  @override
  Widget build(BuildContext context) {
    final l = AppLocalizations.of(context);
    return Wrap(
      alignment: WrapAlignment.center,
      children: [
        TextButton(
          key: const Key('legal.privacy'),
          onPressed: () => _open(context, '/legal/privacy'),
          child: Text(l.legalPrivacy),
        ),
        TextButton(
          key: const Key('legal.dataRequests'),
          onPressed: () => _open(context, '/legal/data-requests'),
          child: Text(l.legalDataRequests),
        ),
      ],
    );
  }
}
