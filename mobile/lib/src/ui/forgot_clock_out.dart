import 'package:material_ui/material_ui.dart';

import '../../l10n/app_localizations.dart';
import 'app_scope.dart';
import 'attendance_screen.dart' show hoursText;
import 'messages.dart';
import 'theme.dart';
import 'widgets.dart';

/// A day with a clock-in and no clock-out (from the last week).
class MissingClockOut {
  const MissingClockOut({
    required this.date,
    required this.clockIn,
    required this.pending,
  });

  factory MissingClockOut.fromJson(Map<String, dynamic> json) =>
      MissingClockOut(
        date: json['date'] as String,
        clockIn: DateTime.parse(json['clockIn'] as String).toLocal(),
        pending: json['pending'] == true,
      );

  /// yyyy-MM-dd, the company's date of the clock-in.
  final String date;
  final DateTime clockIn;

  /// A request for this day already waits for the manager.
  final bool pending;
}

Future<MissingClockOut?> loadMissingClockOut(BuildContext context) async {
  final json = await AppScope.of(
    context,
  ).api.client.get('/api/mobile/attendance/forgot-clock-out');
  final day = json['day'];
  return day is Map<String, dynamic> ? MissingClockOut.fromJson(day) : null;
}

/// Asks the manager to record the clock-out the employee forgot.
/// Returns true when the request was sent.
Future<bool> showForgotClockOutSheet(
  BuildContext context,
  MissingClockOut day,
) async {
  final sent = await showModalBottomSheet<bool>(
    context: context,
    isScrollControlled: true,
    useSafeArea: true,
    builder: (_) => _ForgotClockOutSheet(day: day),
  );
  return sent == true;
}

class _ForgotClockOutSheet extends StatefulWidget {
  const _ForgotClockOutSheet({required this.day});

  final MissingClockOut day;

  @override
  State<_ForgotClockOutSheet> createState() => _ForgotClockOutSheetState();
}

class _ForgotClockOutSheetState extends State<_ForgotClockOutSheet> {
  TimeOfDay? _time;
  late final TextEditingController _reason = TextEditingController();
  bool _busy = false;
  String? _error;

  @override
  void dispose() {
    _reason.dispose();
    super.dispose();
  }

  /// Same rule as the server: a time before the clock-in is the next day.
  DateTime? get _leftAt {
    final time = _time;
    if (time == null) return null;
    final start = widget.day.clockIn;
    final sameDay = DateTime(
      start.year,
      start.month,
      start.day,
      time.hour,
      time.minute,
    );
    return sameDay.isAfter(start)
        ? sameDay
        : DateTime(
            start.year,
            start.month,
            start.day + 1,
            time.hour,
            time.minute,
          );
  }

  Future<void> _submit() async {
    final l = AppLocalizations.of(context);
    final time = _time;
    if (time == null) {
      setState(() => _error = l.forgotOutPickTime);
      return;
    }
    setState(() {
      _busy = true;
      _error = null;
    });
    try {
      String two(int v) => v.toString().padLeft(2, '0');
      await AppScope.of(
        context,
      ).api.client.post('/api/mobile/attendance/forgot-clock-out', {
        'date': widget.day.date,
        'time': '${two(time.hour)}:${two(time.minute)}',
        'reason': _reason.text.trim().isEmpty
            ? l.forgotOutDefaultReason
            : _reason.text.trim(),
      });
      if (mounted) Navigator.of(context).pop(true);
    } on Object catch (error) {
      if (mounted) setState(() => _error = errorMessage(l, error));
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    final l = AppLocalizations.of(context);
    final locale = Localizations.localeOf(context).toLanguageTag();
    final clockIn = TimeOfDay.fromDateTime(widget.day.clockIn);
    // Keep the submit button reachable when the keyboard or a short viewport
    // leaves less room than the form needs.
    return SingleChildScrollView(
      padding: EdgeInsets.fromLTRB(
        Gap.l,
        Gap.l,
        Gap.l,
        MediaQuery.viewInsetsOf(context).bottom + Gap.l,
      ),
      child: Column(
        mainAxisSize: MainAxisSize.min,
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          Text(l.forgotOutTitle, style: Theme.of(context).textTheme.titleLarge),
          const SizedBox(height: Gap.s),
          Text(
            l.forgotOutBody(
              formatDate(locale, widget.day.clockIn),
              clockIn.format(context),
            ),
          ),
          const SizedBox(height: Gap.l),
          OutlinedButton.icon(
            key: const Key('forgotOut.time'),
            style: OutlinedButton.styleFrom(
              minimumSize: const Size.fromHeight(52),
            ),
            onPressed: () async {
              final picked = await showTimePicker(
                context: context,
                initialTime: _time ?? TimeOfDay.now(),
                helpText: l.forgotOutTimeLabel,
              );
              if (picked != null) setState(() => _time = picked);
            },
            icon: const Icon(Icons.schedule),
            label: Text(
              _time == null ? l.forgotOutTimeLabel : _time!.format(context),
            ),
          ),
          // The full date and length make an AM/PM slip obvious before sending.
          if (_leftAt case final leftAt?) ...[
            const SizedBox(height: Gap.s),
            Text(
              l.forgotOutPreview(
                formatDateTime(locale, leftAt),
                hoursText(l, leftAt.difference(widget.day.clockIn).inMinutes),
              ),
              key: const Key('forgotOut.preview'),
              style: const TextStyle(fontWeight: FontWeight.w700),
            ),
          ],
          const SizedBox(height: Gap.m),
          TextField(
            key: const Key('forgotOut.reason'),
            controller: _reason,
            maxLength: 500,
            decoration: InputDecoration(labelText: l.forgotOutReasonLabel),
          ),
          if (_error != null) ...[
            ErrorBanner(message: _error!),
            const SizedBox(height: Gap.s),
          ],
          BigButton(
            key: const Key('forgotOut.submit'),
            label: l.forgotOutSend,
            icon: Icons.send,
            busy: _busy,
            onPressed: _submit,
          ),
          const SizedBox(height: Gap.s),
          Text(
            l.forgotOutNote,
            style: TextStyle(
              color: Theme.of(context).colorScheme.onSurfaceVariant,
            ),
          ),
        ],
      ),
    );
  }
}

/// Home banner for a day whose clock-out is missing.
class MissingClockOutBanner extends StatelessWidget {
  const MissingClockOutBanner({
    super.key,
    required this.day,
    required this.onRequest,
  });

  final MissingClockOut day;
  final VoidCallback onRequest;

  @override
  Widget build(BuildContext context) {
    final l = AppLocalizations.of(context);
    final locale = Localizations.localeOf(context).toLanguageTag();
    final scheme = Theme.of(context).colorScheme;
    return Container(
      key: const Key('home.missingClockOut'),
      padding: const EdgeInsets.all(Gap.m),
      decoration: BoxDecoration(
        color: day.pending
            ? scheme.surfaceContainerHighest
            : BrandTheme.of(context).warningContainer,
        borderRadius: BorderRadius.circular(Radii.m),
      ),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          Text(
            day.pending
                ? l.forgotOutPending(formatDate(locale, day.clockIn))
                : l.forgotOutBanner(formatDate(locale, day.clockIn)),
            style: Theme.of(context).textTheme.titleSmall,
          ),
          if (!day.pending) ...[
            const SizedBox(height: Gap.s),
            Align(
              alignment: AlignmentDirectional.centerStart,
              child: FilledButton.icon(
                key: const Key('home.forgotOut'),
                onPressed: onRequest,
                icon: const Icon(Icons.edit_calendar_outlined),
                label: Text(l.forgotOutButton),
              ),
            ),
          ],
        ],
      ),
    );
  }
}
