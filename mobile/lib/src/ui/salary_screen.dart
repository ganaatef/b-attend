import 'package:material_ui/material_ui.dart';

import '../../l10n/app_localizations.dart';
import '../api/api_client.dart';
import '../api/models.dart';
import '../api/staff_extras.dart';
import 'app_scope.dart';
import 'fx.dart';
import 'messages.dart';
import 'theme.dart';

class _Line {
  const _Line(this.label, this.amount);
  final String label;
  final int amount;
}

class _SalaryView {
  const _SalaryView({
    required this.title,
    required this.estimate,
    required this.net,
    required this.basic,
    required this.additions,
    required this.deductions,
    required this.currency,
  });
  final String title;
  final bool estimate;
  final int net;
  final int basic;
  final List<_Line> additions;
  final List<_Line> deductions;
  final String currency;
}

/// Salary by month: final net, basic, then additions and deductions line by
/// line. The running month is an estimate from attendance so far.
class SalaryScreen extends StatefulWidget {
  const SalaryScreen({super.key});

  @override
  State<SalaryScreen> createState() => _SalaryScreenState();
}

class _SalaryScreenState extends State<SalaryScreen> {
  Future<List<_SalaryView>>? _future;
  int _selected = 0;

  @override
  void didChangeDependencies() {
    super.didChangeDependencies();
    _future ??= _load();
  }

  Future<List<_SalaryView>> _load() async {
    final api = AppScope.of(context).api;
    final l = AppLocalizations.of(context);
    final locale = Localizations.localeOf(context).toLanguageTag();
    final views = <_SalaryView>[];
    final month = await api.monthTracker();
    // The month payroll closes in: 27 December is January when closing on the 25th.
    final closes = month.to ?? DateTime.now();
    final e = month.expected;
    if (e.isNotEmpty) {
      views.add(
        _SalaryView(
          title: l.salaryThisMonth(
            formatMonth(locale, DateTime(closes.year, closes.month)),
          ),
          estimate: true,
          net: e['net'] ?? 0,
          basic: e['base'] ?? 0,
          currency: month.currency,
          additions: [
            _Line(l.salaryOvertime, e['overtimePay'] ?? 0),
            _Line(l.salaryIncentives, e['ruleIncentives'] ?? 0),
          ],
          deductions: [
            _Line(l.salaryAbsence, e['absenceDeduction'] ?? 0),
            _Line(l.salaryLate, e['lateDeduction'] ?? 0),
            _Line(l.salaryPenalties, e['ruleDeductions'] ?? 0),
          ],
        ),
      );
    }
    try {
      final slips = await api.payslips();
      for (final Payslip p in slips.payslips) {
        views.add(
          _SalaryView(
            title: formatMonth(locale, DateTime(p.year, p.month)),
            estimate: false,
            net: p.netAmount,
            basic: p.baseSalary,
            currency: slips.currency,
            additions: [
              _Line(l.salaryOvertime, p.overtimePay),
              _Line(l.salaryBonuses, p.grossAdditions),
              _Line(l.salaryIncentives, p.ruleIncentives),
              _Line(l.paidByCompany, p.statutoryCompanyPaid),
            ],
            deductions: [
              _Line(l.salaryAbsence, p.absenceDeduction),
              _Line(l.salaryLate, p.lateDeduction),
              _Line(l.salaryPenalties, p.ruleDeductions),
              _Line(l.salaryOtherDeductions, p.grossDeductions),
              _Line(l.salaryInsurance, p.insuranceEmployee),
              _Line(l.salaryTax, p.incomeTax),
              _Line(l.salaryMartyrs, p.martyrsFund),
            ],
          ),
        );
      }
    } on ApiException catch (error) {
      if (error.code != 'PAYSLIPS_DISABLED') rethrow;
    }
    return views;
  }

  @override
  Widget build(BuildContext context) {
    final l = AppLocalizations.of(context);
    return Scaffold(
      appBar: AppBar(title: Text(l.salaryTitle)),
      body: FutureBuilder<List<_SalaryView>>(
        future: _future,
        builder: (context, snapshot) {
          if (snapshot.hasError) {
            return Center(
              child: Padding(
                padding: const EdgeInsets.all(Gap.l),
                child: Text(errorMessage(l, snapshot.error!)),
              ),
            );
          }
          final views = snapshot.data;
          if (views == null) {
            return const Center(child: CircularProgressIndicator());
          }
          if (views.isEmpty) {
            return Center(
              child: Padding(
                padding: const EdgeInsets.all(Gap.l),
                child: Text(l.salaryHidden, textAlign: TextAlign.center),
              ),
            );
          }
          final view = views[_selected.clamp(0, views.length - 1)];
          return ListView(
            padding: pagePadding(context),
            children: [
              SurfaceCard(
                padding: const EdgeInsets.symmetric(horizontal: Gap.m),
                child: DropdownButtonHideUnderline(
                  child: DropdownButton<int>(
                    key: const Key('salary.month'),
                    isExpanded: true,
                    value: _selected,
                    icon: const Icon(Icons.expand_more),
                    items: [
                      for (final (i, v) in views.indexed)
                        DropdownMenuItem(
                          value: i,
                          child: Row(
                            children: [
                              const Icon(
                                Icons.calendar_today_outlined,
                                size: 20,
                              ),
                              const SizedBox(width: Gap.s),
                              Text(v.title),
                            ],
                          ),
                        ),
                    ],
                    onChanged: (i) => setState(() => _selected = i ?? 0),
                  ),
                ),
              ),
              SurfaceCard(
                key: const Key('salary.net'),
                child: Row(
                  children: [
                    Expanded(
                      child: Text(
                        view.estimate ? l.salaryNetEstimate : l.salaryNet,
                        style: Theme.of(context).textTheme.titleMedium,
                      ),
                    ),
                    Text(
                      formatMoney(l, view.net, view.currency),
                      style: Theme.of(context).textTheme.headlineSmall
                          ?.copyWith(fontWeight: FontWeight.w800),
                    ),
                  ],
                ),
              ),
              if (view.estimate)
                Padding(
                  padding: const EdgeInsets.only(bottom: Gap.m),
                  child: Text(
                    l.salaryEstimateNote,
                    style: TextStyle(
                      color: Theme.of(context).colorScheme.onSurfaceVariant,
                    ),
                  ),
                ),
              SectionHeader(l.salaryDetails),
              SurfaceCard(
                child: Row(
                  children: [
                    Expanded(
                      child: Text(
                        l.salaryBasic,
                        style: Theme.of(context).textTheme.titleMedium,
                      ),
                    ),
                    Text(formatMoney(l, view.basic, view.currency)),
                  ],
                ),
              ),
              _Group(
                title: l.salaryAdditions,
                lines: view.additions,
                currency: view.currency,
                positive: true,
              ),
              _Group(
                title: l.salaryDeductions,
                lines: view.deductions,
                currency: view.currency,
                positive: false,
              ),
            ],
          );
        },
      ),
    );
  }
}

class _Group extends StatelessWidget {
  const _Group({
    required this.title,
    required this.lines,
    required this.currency,
    required this.positive,
  });
  final String title;
  final List<_Line> lines;
  final String currency;
  final bool positive;

  @override
  Widget build(BuildContext context) {
    final l = AppLocalizations.of(context);
    final shown = lines.where((line) => line.amount != 0).toList();
    final total = shown.fold<int>(0, (sum, line) => sum + line.amount);
    final color = positive
        ? BrandTheme.of(context).success
        : Theme.of(context).colorScheme.error;
    return SurfaceCard(
      padding: EdgeInsets.zero,
      child: Theme(
        data: Theme.of(context).copyWith(dividerColor: Colors.transparent),
        child: ExpansionTile(
          leading: Container(
            padding: const EdgeInsets.all(6),
            decoration: BoxDecoration(
              color: color.withValues(alpha: 0.12),
              borderRadius: BorderRadius.circular(10),
            ),
            child: Icon(
              positive
                  ? Icons.add_box_outlined
                  : Icons.indeterminate_check_box_outlined,
              color: color,
            ),
          ),
          title: Text(title, style: Theme.of(context).textTheme.titleMedium),
          trailing: Text(
            formatMoney(l, total, currency),
            style: TextStyle(color: color, fontWeight: FontWeight.w700),
          ),
          children: [
            if (shown.isEmpty)
              Padding(
                padding: const EdgeInsets.all(Gap.m),
                child: Text(l.monthNothing),
              ),
            for (final line in shown)
              ListTile(
                dense: true,
                title: Text(line.label),
                trailing: Text(formatMoney(l, line.amount, currency)),
              ),
          ],
        ),
      ),
    );
  }
}
