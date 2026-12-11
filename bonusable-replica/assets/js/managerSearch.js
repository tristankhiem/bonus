/* Minification failed. Returning unminified contents.
(109,40-41): run-time error JS1195: Expected expression: .
(109,57-58): run-time error JS1003: Expected ':': )
(110,30-37): run-time error JS1010: Expected identifier: 'years'
(110,30-37): run-time error JS1326: Expected binding syntax: 'years'
(110,30-37): run-time error JS1193: Expected ',' or ')': 'years'
(110,30-37): run-time error JS1006: Expected ')': 'years'
(110,30-37): run-time error JS1008: Expected '{': 'years'
(110,37-38): run-time error JS1195: Expected expression: ,
(110,69): run-time error JS1004: Expected ';'
(110,69-70): run-time error JS1195: Expected expression: )
(114,1-2): run-time error JS1006: Expected ')': }
(113,6): run-time error JS1004: Expected ';'
(114,2-3): run-time error JS1195: Expected expression: )
(107,5-34): run-time error JS1301: End of file encountered before function is properly closed: function rebindYearSelector()
(116,1): run-time error JS1107: Expecting more source characters
(2,21-32): run-time error JS1301: End of file encountered before function is properly closed: function ()
(116,1): run-time error JS1107: Expecting more source characters
(116,1): run-time error JS1006: Expected ')'
(110,17,111,14): run-time error JS1314: Implicit property name must be identifier: updateFilter('years', $(e.currentTarget).val() || []);
            }
 */
/*global IdtGrid:false,SearchCommissionGrid:false,MvcGrid*/
const searchPage = (function () {
    const amountOptions = { roundingMethod: AutoNumeric.options.roundingMethod.halfUpSymmetric, unformatOnSubmit: true };
    let anAmountObjects = [];
    let originalYears = [];
    let filterParams = {
        managerId: '',
        years: [],
        commissionIds: [],
        bonusType: null,
        paymentStatus: null,
        fromDate: null,
        endDate: null,
    }

    return {
        closeYearSelectorPopup: closeYearSelectorPopup,
        rebindYearSelector: rebindYearSelector,
        refillOverview: refillOverview,
        updateFilter: updateFilter,
        bindParams: bindParams,
        init: init
    };

    function init() {
        rebindYearSelector();
        refillOverview();
    }

    function bindParams(params) {
        Object.assign(filterParams, params);
    }

    function formatAmount() {
        anAmountObjects = AutoNumeric.multiple('.an-amount', amountOptions);
        idtHelper.initAutoNumeric('.an-amount', anAmountObjects, amountOptions);

        //format tooltip value
        $('.tooltip-value').each((i, el) => {
            let tipVal = $(el).find('input.an-amount').val().toString();
            if (tipVal) $(el).attr('title', tipVal);
        })
    }

    function refillOverview() {
        let overview = $('#overview');
        let url = overview.data('url');
        let params = $.param(filterParams, true);
        $.get(url, params)
            .done(function (response) {
                overview.html(response);
            })
            .always(function () {
                MAF.Select2.loadAll(overview);
                MAF.DateTimePicker.loadAll(overview);
                originalYears = filterParams.years;
                $('[data-toggle="tooltip"]').tooltip();
                rebindYearSelector();
                formatAmount();
                filterPayments();
                if (commissionPaymentPage) commissionPaymentPage.init();
                if (htmlHelper) htmlHelper.init();
            });
    }

    function updateFilter(key, value) {
        if (Object.keys(filterParams).includes(key)) {
            filterParams[key] = value;
            if (key === 'managerId' || key === 'years') {
                filterParams.commissionIds = null;
                filterParams.bonusType = null;
                filterParams.paymentStatus = null;
                filterParams.fromDate = null;
                filterParams.endDate = null;
            }
            refillOverview();
            //update url by using replaceState
            let queryParams = Object.fromEntries(Object.entries(filterParams).filter(([key, value]) => value !== null && value !== ''));
            window.history.replaceState(null, '', `?${$.param(queryParams, true)}`);
        }
    }

    function filterPayments() {
        let allRows = $('.payment-line');
        let dateFormat = 'DD-MM-YYYY';
        let filterPaymentDate = filterParams.fromDate || filterParams.endDate;
        let fromDate = filterParams.fromDate ? moment(filterParams.fromDate, dateFormat) : undefined;
        let endDate = filterParams.endDate ? moment(filterParams.endDate, dateFormat) : undefined;
        allRows.each(function (i, r) {
            let row = $(r);
            if ((filterParams.bonusType && row.data('bonusType') != filterParams.bonusType)
                || (filterParams.paymentStatus && row.data('paymentStatus') != filterParams.paymentStatus)
                || (filterPaymentDate && !moment(row.data('paymentDate'), dateFormat).isBetween(fromDate, endDate, '[]'))) {
                row.hide();
            }
        })
    }

    function closeYearSelectorPopup(years) {
        if ($(originalYears).not(years).length === 0 && $(years).not(originalYears).length === 0) {
            return;
        }
        updateFilter('years', years);
    }

    // register event on "Remove Item" option
    function rebindYearSelector() {
        $("#ClosingYears").on("select2:unselect", function (e) {
            if (e.params.originalEvent?.type === "click") {
                updateFilter('years', $(e.currentTarget).val() || []);
            }
        });
    }
})();
;
