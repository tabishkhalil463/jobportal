// profile_education_formset.js
$(function () {
    // --- Formset logic for education ---
    function updateFormsetIndices(prefix) {
        let entries = $(`#${prefix}-formset .${prefix}-entry`).not('.deleted');
        entries.each(function(i) {
            $(this).find('input, select, textarea, label').each(function() {
                let name = $(this).attr('name');
                if (name && name.match(new RegExp(`^${prefix}-\\d+-`))) {
                    $(this).attr('name', name.replace(new RegExp(`^${prefix}-\\d+-`), `${prefix}-${i}-`));
                }
                let id = $(this).attr('id');
                if (id && id.match(new RegExp(`^id_${prefix}-\\d+-`))) {
                    $(this).attr('id', id.replace(new RegExp(`^id_${prefix}-\\d+-`), `id_${prefix}-${i}-`));
                }
                let labelFor = $(this).attr('for');
                if (labelFor && labelFor.match(new RegExp(`^id_${prefix}-\\d+-`))) {
                    $(this).attr('for', labelFor.replace(new RegExp(`^id_${prefix}-\\d+-`), `id_${prefix}-${i}-`));
                }
            });
        });
        $(`#id_${prefix}-TOTAL_FORMS`).val(entries.length);
    }

    // Remove template fields before submit
    function removeTemplateFields($form) {
        $form.find('[name*="__prefix__"]').remove();
    }

    // Add new education entry
    $('#add-education').click(function() {
        let totalForms = $('#id_form-TOTAL_FORMS');
        let formIdx = parseInt(totalForms.val());
        let tpl = $('#education-formset .education-entry:first').clone(true);
        tpl.removeClass('deleted').show();
        tpl.find('input, select, textarea').each(function() {
            let name = $(this).attr('name');
            if (name) {
                let newName = name.replace(/-\d+-/, '-' + formIdx + '-');
                let id = 'id_' + newName;
                $(this).attr({ name: newName, id: id }).val('');
                if ($(this).is(':checkbox')) $(this).prop('checked', false);
            }
        });
        tpl.find('.other-field').hide().val('').prop('required', false);
        tpl.find('.invalid-feedback').text('').hide();
        totalForms.val(formIdx + 1);
        if (window.flatpickr) flatpickr(tpl.find("input[name$='graduation_year']"), { dateFormat: 'Y-m-d' });
        $('#education-formset').append(tpl);
        updateFormsetIndices('education');
    });

    // Remove education entry
    $(document).on('click', '.remove-education', function() {
        let entry = $(this).closest('.education-entry');
        entry.find('input[name$="-DELETE"]').prop('checked', true);
        entry.addClass('deleted').hide();
        updateFormsetIndices('education');
    });

    // Tab navigation
    $('#education-back').click(function() {
        $('#profileTabs a[href="#details"]').tab('show');
    });
    $('#education-next').click(function(e) {
        e.preventDefault();
        $('#profileTabs a[href="#work"]').tab('show');
    });
}); 