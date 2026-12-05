// profile_work_formset.js
$(function () {
    // --- Formset logic for work ---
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

    // Handle form submission
    $('#update-profile').on('click', function(e) {
        e.preventDefault();
        var $form = $(this).closest('form');
        updateFormsetIndices('work');
        removeTemplateFields($form);
        var formData = $form.serialize();
        $.ajax({
            url: '/profile/update/',
            type: 'POST',
            data: formData,
            headers: { 'X-CSRFToken': $('[name=csrfmiddlewaretoken]').val() },
            success: function(response) {
                if (response.success) {
                    $('<div class="alert alert-success">Profile updated successfully!</div>')
                        .insertBefore($form)
                        .delay(5000)
                        .fadeOut(function() { $(this).remove(); });
                } else {
                    $('<div class="alert alert-danger">' + (response.error || 'Error updating profile. Please try again.') + '</div>')
                        .insertBefore($form)
                        .delay(5000)
                        .fadeOut(function() { $(this).remove(); });
                }
            },
            error: function(xhr) {
                $('<div class="alert alert-danger">Error updating profile. Please try again.</div>')
                    .insertBefore($form)
                    .delay(5000)
                    .fadeOut(function() { $(this).remove(); });
            }
        });
    });
});
