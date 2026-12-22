import { ReactNode, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Alert, Animated, PanResponder, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { router, useFocusEffect } from 'expo-router';
import * as Speech from 'expo-speech';

import { difficulties } from '../constants/difficulties';
import { combatStyles, techniques } from '../constants/techniques';
import type { CombatStyle } from '../constants/techniques';

import {
    ComboBuilderDraft,
    Combo,
    CustomTechnique,
    deleteCombo,
    getComboBuilderDraft,
    getCombos,
    getCustomTechniques,
    saveComboBuilderDraft,
    saveCombo,
    saveCustomTechnique,
    markComboUsed,
    updateCombo,
} from '../repositories/comboRepository';
import { useAppTheme } from '../contexts/ThemeContext';
import { generateCombo } from '../utils/comboGenerator';
import { hapticHeavy, hapticSelection, hapticSuccess } from '../utils/haptics';
import { useFeedback } from '../contexts/FeedbackContext';
import { coachAssistant } from '../services/coachAssistant';

import {
    Button,
    Card,
    ChoiceChip,
    Field,
    FormSection,
    FormSummary,
    Label,
    Page,
    s,
} from '../components/CoachUI';

function DraggableStep({
  children,
  index,
  enabled,
  onMove,
  onStart,
}: {
  children: ReactNode;
  index: number;
  enabled: boolean;
  onMove: (from: number, to: number) => void;
  onStart: (index: number) => void;
}) {
  const [translateY] = useState(() => new Animated.Value(0));
  const responder = useMemo(
    () => PanResponder.create({
      onMoveShouldSetPanResponder: (_, gesture) =>
        enabled && Math.abs(gesture.dy) > 8 && Math.abs(gesture.dy) > Math.abs(gesture.dx),
      onPanResponderGrant: () => onStart(index),
      onPanResponderMove: (_, gesture) => translateY.setValue(gesture.dy),
      onPanResponderRelease: (_, gesture) => {
        onMove(index, index + Math.round(gesture.dy / 56));
        translateY.setValue(0);
      },
      onPanResponderTerminate: () => translateY.setValue(0),
    }),
    [enabled, index, onMove, onStart, translateY]
  );

  return (
    <Animated.View
      {...responder.panHandlers}
      style={{ transform: [{ translateY }] }}
    >
      {children}
    </Animated.View>
  );
}

export default function ComboBuilder() {
    const { colors } = useAppTheme();
    const [combo, setCombo] = useState<string[]>([]);
    const [name, setName] = useState('');
    const [notes, setNotes] = useState('');
    const [difficulty, setDifficulty] = useState('');
    const [tags, setTags] = useState('');
    const [stance, setStance] = useState('Any');
    const [tempo, setTempo] = useState('Technical');
    const [equipment, setEquipment] = useState('Any');
    const [confidence, setConfidence] = useState(0);
    const [generatorLength, setGeneratorLength] = useState(5);
    const [avoidRepeats, setAvoidRepeats] = useState(true);
    const [style, setStyle] = useState<'All styles' | CombatStyle>('All styles');
    const [rows, setRows] = useState<Combo[]>([]);
    const [customTechniques, setCustomTechniques] = useState<CustomTechnique[]>([]);
    const [editing, setEditing] = useState<Combo>();
    const [error, setError] = useState('');
    const [busy, setBusy] = useState(false);
    const [draftReady, setDraftReady] = useState(false);
    const [techniqueSearch, setTechniqueSearch] = useState('');
    const [selectedCategory, setSelectedCategory] = useState('All');
    const [favoriteTechniques, setFavoriteTechniques] = useState<string[]>([]);
    const [recentTechniques, setRecentTechniques] = useState<string[]>([]);
    const [activeTab, setActiveTab] = useState<'build' | 'saved'>('build');
    const [savedSearch, setSavedSearch] = useState('');
    const [savedFilter, setSavedFilter] = useState<'all' | 'favorites'>('all');
    const [savedStyle, setSavedStyle] = useState<'All styles' | CombatStyle>('All styles');
    const [savedDifficulty, setSavedDifficulty] = useState('');
    const [savedSort, setSavedSort] = useState<'newest' | 'name' | 'length' | 'used'>('newest');
    const [expandedSavedNotes, setExpandedSavedNotes] = useState<Set<string>>(() => new Set());
    const showFeedback = useFeedback();
    const [saveDetailsOpen, setSaveDetailsOpen] = useState(false);
    const [draggedStep, setDraggedStep] = useState<number>();
    const [recentlyDeleted, setRecentlyDeleted] = useState<Combo>();
    const [addingTechnique, setAddingTechnique] = useState(false);
    const [speakingComboId, setSpeakingComboId] = useState<string>();
    const speechGeneration = useRef(0);
    const [newTechniqueName, setNewTechniqueName] = useState('');
    const [newTechniqueCategory, setNewTechniqueCategory] = useState(
        Object.keys(techniques)[0]
    );
    const [newTechniqueStyles, setNewTechniqueStyles] = useState<CombatStyle[]>([
        'Boxing',
        'Kickboxing',
        'Muay Thai',
        'MMA',
    ]);

    // The saved list and custom technique library are loaded together to keep filtering consistent.
    const refresh = useCallback(async () => {
        try {
            const [combos, custom] = await Promise.all([
                getCombos(),
                getCustomTechniques(),
            ]);
            setRows(combos);
            setCustomTechniques(custom);
        } catch (e) {
            setError(String(e));
        }
    }, []);

    // Restore the last in-progress sequence after a restart, including the combo being edited.
    useEffect(() => {
        let active = true;
        const restoreDraft = async () => {
            try {
                const [savedRows, savedCustomTechniques, draft] = await Promise.all([
                    getCombos(),
                    getCustomTechniques(),
                    getComboBuilderDraft(),
                ]);
                if (!active) return;

                setRows(savedRows);
                setCustomTechniques(savedCustomTechniques);
                if (draft) {
                    setName(draft.name);
                    setCombo(draft.techniques);
                    setNotes(draft.notes);
                    setDifficulty(draft.difficulty);
                    setTags((draft.tags ?? []).join(', '));
                    setStance(draft.stance ?? 'Any');
                    setTempo(draft.tempo ?? 'Technical');
                    setEquipment(draft.equipment ?? 'Any');
                    setConfidence(draft.confidence ?? 0);
                    setStyle(
                        combatStyles.find((item) => item === draft.style) ??
                            'All styles'
                    );
                    setFavoriteTechniques(draft.favoriteTechniques);
                    setRecentTechniques(draft.recentTechniques);

                    const savedEdit = draft.editingId
                        ? savedRows.find((row) => row.id === draft.editingId)
                        : undefined;
                    if (savedEdit) {
                        setEditing(savedEdit);
                    } else if (draft.editingId) {
                        setError(
                            'Draft restored as a new combo because the original combo is no longer available.'
                        );
                    }
                }
            } catch (e) {
                if (active) setError(String(e));
            } finally {
                if (active) setDraftReady(true);
            }
        };

        void restoreDraft();
        return () => {
            active = false;
        };
    }, []);

    useFocusEffect(
        useCallback(() => {
            void refresh();
        }, [refresh])
    );

    // Debounce draft writes so typing and rapid step changes do not repeatedly hit SQLite.
    useEffect(() => {
        if (!draftReady) return;
        const draft: ComboBuilderDraft = {
            name,
            techniques: combo,
            notes,
            difficulty,
            style,
            tags: tags.split(',').map(tag => tag.trim()).filter(Boolean),
            stance,
            tempo,
            equipment,
            confidence,
            editingId: editing?.id,
            favoriteTechniques,
            recentTechniques,
        };
        const timer = setTimeout(() => {
            void saveComboBuilderDraft(draft).catch((e) =>
                setError(`Could not save the combo draft: ${String(e)}`)
            );
        }, 250);
        return () => clearTimeout(timer);
    }, [
        combo,
        difficulty,
        draftReady,
        editing?.id,
        favoriteTechniques,
        name,
        notes,
        recentTechniques,
        style,
        tags,
        stance,
        tempo,
        equipment,
        confidence,
    ]);

    const clear = (force = false) => {
        const hasDraft = combo.length > 0 || name.trim() !== '' || notes.trim() !== '';
        if (!force && hasDraft) {
            Alert.alert(
                'Clear this draft?',
                'The current sequence and details will be removed.',
                [
                    { text: 'Keep editing', style: 'cancel' },
                    { text: 'Clear draft', style: 'destructive', onPress: () => clear(true) },
                ]
            );
            return;
        }
        setCombo([]);
        setName('');
        setNotes('');
        setDifficulty('');
        setTags('');
        setStance('Any');
        setTempo('Technical');
        setEquipment('Any');
        setConfidence(0);
        setStyle('All styles');
        setEditing(undefined);
        setError('');
    };

    // Quick-add state doubles as generator training data through recency and favorites.
    const addTechnique = (technique: string) => {
        setCombo((current) => [...current, technique]);
        hapticSelection();
        setRecentTechniques((current) =>
            [technique, ...current.filter((item) => item !== technique)].slice(0, 8)
        );
        setError('');
    };

    const toggleTechniqueFavorite = (technique: string) => {
        setFavoriteTechniques((current) =>
            current.includes(technique)
                ? current.filter((item) => item !== technique)
                : [technique, ...current]
        );
    };

    const moveStep = (index: number, direction: -1 | 1) => {
        setCombo((current) => {
            const target = index + direction;
            if (target < 0 || target >= current.length) return current;
            const reordered = [...current];
            [reordered[index], reordered[target]] = [
                reordered[target],
                reordered[index],
            ];
            return reordered;
        });
    };

    const duplicateStep = (index: number) => {
        setCombo((current) => [
            ...current.slice(0, index + 1),
            current[index],
            ...current.slice(index + 1),
        ]);
    };

    const dropStep = (target: number) => {
        if (draggedStep === undefined || draggedStep === target) {
            setDraggedStep(undefined);
            return;
        }
        setCombo((current) => {
            const reordered = [...current];
            const [moved] = reordered.splice(draggedStep, 1);
            reordered.splice(target, 0, moved);
            return reordered;
        });
        setDraggedStep(undefined);
        hapticSelection();
    };

    const generateRandomCombo = () => {
        // Generate only from the currently visible discipline/category/search pool.
        const pool = groupedTechniques.flatMap((group) =>
            group.items.map((item) => ({ name: item.name, category: group.category }))
        );
        if (pool.length === 0) {
            setError('No techniques match the current style and category filters.');
            return;
        }
        const generated = generateCombo({
            techniques: pool,
            savedCombos: rows,
            style,
            difficulty,
            favoriteTechniques,
            length: generatorLength,
            avoidRepeats,
        });
        setCombo(generated);
        setError('');
        hapticSuccess();
        setRecentTechniques((current) =>
            [...new Set([...generated, ...current])].slice(0, 8)
        );
    };

    const generateAiCombo = async () => {
        const availableTechniques = [...new Set(groupedTechniques.flatMap(group =>
            group.items.map(item => item.name)
        ))];
        if (availableTechniques.length === 0) {
            setError('No techniques match the current style and category filters.');
            return;
        }
        setBusy(true);
        setError('');
        try {
            const result = await coachAssistant({
                type: 'combo',
                style,
                difficulty: difficulty || undefined,
                stance,
                tempo,
                equipment,
                length: generatorLength,
                avoidRepeats,
                availableTechniques,
                goals: notes || undefined,
            });
            const allowed = new Set(availableTechniques.map(item => item.toLocaleLowerCase()));
            const generated = (result.techniques ?? []).filter(technique =>
                allowed.has(technique.toLocaleLowerCase())
            );
            if (generated.length !== generatorLength) {
                throw new Error(`The AI draft did not use exactly ${generatorLength} techniques from the active library. Try again or use the local generator.`);
            }
            setCombo(generated);
            if (!name.trim() && result.name?.trim()) setName(result.name.trim());
            if (result.notes?.trim() && !notes.trim()) setNotes(result.notes.trim());
            setRecentTechniques(current =>
                [...new Set([...generated, ...current])].slice(0, 8)
            );
            showFeedback({ message: 'AI combo draft added. Review it before saving or training.', tone: 'success' });
            hapticSuccess();
        } catch (cause) {
            setError(String(cause));
        } finally {
            setBusy(false);
        }
    };

    useEffect(() => () => {
        speechGeneration.current++;
        Speech.stop();
    }, []);

    const announceCombo = async (comboToSpeak: Combo) => {
        const steps = comboToSpeak.techniques;
        if (steps.length === 0) return;
        const generation = ++speechGeneration.current;
        await Speech.stop();
        setSpeakingComboId(comboToSpeak.id);
        const rate = comboToSpeak.tempo === 'Fast'
            ? 1.25
            : comboToSpeak.tempo === 'Flow'
              ? 1
              : 0.82;
        try {
            for (const [index, step] of steps.entries()) {
                await new Promise<void>((resolve, reject) => {
                    Speech.speak(`Step ${index + 1}. ${step}`, {
                        rate,
                        pitch: 1,
                        onDone: resolve,
                        onStopped: resolve,
                        onError: reject,
                    });
                });
                if (speechGeneration.current !== generation) return;
            }
            await markComboUsed(comboToSpeak.id);
        } catch (cause) {
            setError(`Could not speak this combination: ${String(cause)}`);
        } finally {
            if (speechGeneration.current === generation) setSpeakingComboId(undefined);
        }
    };

    const act = async (fn: () => Promise<unknown>) => {
        if (busy) return;

        setBusy(true);

        try {
            await fn();
            await refresh();
        } catch (e) {
            setError(String(e));
        } finally {
            setBusy(false);
        }
    };

    const submit = () => {
        if (!name.trim()) {
            setError('Enter a name for this combination.');
            return;
        }
        if (!combo.length) {
            setError('Add at least one technique to the sequence.');
            return;
        }
        setError('');

        void act(async () => {
            if (editing) {
                await updateCombo({
                    ...editing,
                    name: name.trim(),
                    techniques: combo,
                    notes,
                    difficulty,
                    style,
                    tags: tags.split(',').map(tag => tag.trim()).filter(Boolean),
                    stance,
                    tempo,
                    equipment,
                    confidence,
                });
            } else {
                await saveCombo(
                    name.trim(),
                    combo,
                    notes,
                    difficulty,
                    style,
                    {
                        tags: tags.split(',').map(tag => tag.trim()).filter(Boolean),
                        stance,
                        tempo,
                        equipment,
                        confidence,
                    }
                );
            }

            showFeedback({ message: editing ? 'Combination updated.' : 'Combination saved.', tone: 'success' });
            clear(true);
        });
    };

    // Merge built-in and user-created techniques before applying the active library filters.
    const groupedTechniques = (() => {
        const query = techniqueSearch.trim().toLowerCase();
        const library = Object.fromEntries(
            Object.entries(techniques).map(([category, items]) => [category, [...items]])
        );
        for (const technique of customTechniques) {
            library[technique.category] ??= [];
            library[technique.category].push({
                name: technique.name,
                styles: technique.styles,
            });
        }

        return Object.entries(library)
            .map(([category, items]) => ({
                category,
                items: items.filter(
                    (item) =>
                        (selectedCategory === 'All' || category === selectedCategory) &&
                        (style === 'All styles' || item.styles.includes(style)) &&
                        item.name.toLowerCase().includes(query)
                ),
            }))
            .filter((group) => group.items.length > 0);
    })();

    const allTechniqueNames = [
        ...Object.values(techniques).flat().map((item) => item.name),
        ...customTechniques.map((item) => item.name),
    ];

    const submitTechnique = () => {
        const name = newTechniqueName.trim();
        if (!name) {
            setError('Enter a name for the technique.');
            return;
        }
        if (
            allTechniqueNames.some(
                (item) => item.toLocaleLowerCase() === name.toLocaleLowerCase()
            )
        ) {
            setError('A technique with that name is already in the library.');
            return;
        }
        if (newTechniqueStyles.length === 0) {
            setError('Select at least one discipline for the technique.');
            return;
        }

        void act(async () => {
            await saveCustomTechnique(
                name,
                newTechniqueCategory,
                newTechniqueStyles
            );
            addTechnique(name);
            setNewTechniqueName('');
            setAddingTechnique(false);
        });
    };

    const recentQuickAdd = recentTechniques.filter(
        (technique) => !favoriteTechniques.includes(technique)
    );
    // Favorites are surfaced first in the saved list; additional controls filter this base order.
    const savedCombos = useMemo(
        () =>
            [...rows].sort(
                (left, right) =>
                    right.favourite - left.favourite ||
                    right.createdAt.localeCompare(left.createdAt)
            ),
        [rows]
    );
    const visibleSavedCombos = savedCombos.filter((combo) => {
        const query = savedSearch.trim().toLowerCase();
        const matchesQuery = !query ||
            combo.name.toLowerCase().includes(query) ||
            combo.techniques.some(technique => technique.toLowerCase().includes(query)) ||
            combo.tags?.some(tag => tag.toLowerCase().includes(query));
        return matchesQuery &&
            (savedFilter !== 'favorites' || Boolean(combo.favourite)) &&
            (savedStyle === 'All styles' || combo.style === savedStyle) &&
            (!savedDifficulty || combo.difficulty === savedDifficulty);
    }).sort((left, right) => {
        if (savedSort === 'name') return left.name.localeCompare(right.name);
        if (savedSort === 'length') return left.techniques.length - right.techniques.length;
        if (savedSort === 'used') return (right.useCount ?? 0) - (left.useCount ?? 0);
        return right.createdAt.localeCompare(left.createdAt);
    });

    return (
        <Page>
            <View style={styles.tabs} accessibilityRole="tablist">
                <TouchableOpacity
                    accessibilityRole="tab"
                    accessibilityState={{ selected: activeTab === 'build' }}
                    onPress={() => setActiveTab('build')}
                    style={[
                        styles.tab,
                        {
                            backgroundColor:
                                activeTab === 'build' ? colors.primary : colors.secondaryButton,
                        },
                    ]}
                >
                    <Text
                        style={[
                            styles.tabText,
                            { color: activeTab === 'build' ? '#FFFFFF' : colors.text },
                        ]}
                    >
                        Build
                    </Text>
                </TouchableOpacity>
                <TouchableOpacity
                    accessibilityRole="tab"
                    accessibilityState={{ selected: activeTab === 'saved' }}
                    onPress={() => setActiveTab('saved')}
                    style={[
                        styles.tab,
                        {
                            backgroundColor:
                                activeTab === 'saved' ? colors.primary : colors.secondaryButton,
                        },
                    ]}
                >
                    <Text
                        style={[
                            styles.tabText,
                            { color: activeTab === 'saved' ? '#FFFFFF' : colors.text },
                        ]}
                    >
                        Saved ({rows.length})
                    </Text>
                </TouchableOpacity>
            </View>
            {!draftReady ? (
                <Card>
                    <Label>Restoring your saved draft…</Label>
                </Card>
            ) : (
                <>
                    {activeTab === 'build' ? (
                        <>
                    <Card>
                        <Label>
                            {editing ? 'Editing combo' : 'New combo'} · {combo.length}{' '}
                            {combo.length === 1 ? 'step' : 'steps'}
                        </Label>
                        {combo.length === 0 ? (
                            <Label>Add a technique below to begin your sequence.</Label>
                        ) : (
                            <View style={styles.steps}>
                                {combo.map((technique, index) => (
                                    <DraggableStep
                                        key={`${technique}-${index}`}
                                        index={index}
                                        enabled={draggedStep === index}
                                        onStart={setDraggedStep}
                                        onMove={(from, target) => {
                                            setDraggedStep(undefined);
                                            setCombo(current => {
                                                const bounded = Math.max(0, Math.min(target, current.length - 1));
                                                if (bounded === from) return current;
                                                const reordered = [...current];
                                                const [moved] = reordered.splice(from, 1);
                                                reordered.splice(bounded, 0, moved);
                                                return reordered;
                                            });
                                        }}
                                    >
                                    <View
                                        style={[
                                            styles.stepRow,
                                            {
                                                backgroundColor: colors.input,
                                                borderColor: colors.border,
                                            },
                                        ]}
                                    >
                                        <Text
                                            style={[
                                                styles.stepNumber,
                                                { color: colors.accentText },
                                            ]}
                                        >
                                            {index + 1}
                                        </Text>
                                        <Text
                                            style={[
                                                styles.stepName,
                                                { color: colors.text },
                                            ]}
                                        >
                                            {technique}
                                        </Text>
                                        <TouchableOpacity
                                            accessibilityRole="button"
                                            accessibilityLabel={`Actions for step ${index + 1}: ${technique}`}
                                            accessibilityState={{ selected: draggedStep === index }}
                                            onLongPress={() => {
                                                setDraggedStep(index);
                                                hapticHeavy();
                                            }}
                                            onPress={() => {
                                                if (draggedStep !== undefined) {
                                                    dropStep(index);
                                                    return;
                                                }
                                                Alert.alert(
                                                    technique,
                                                    `Step ${index + 1}`,
                                                    [
                                                        ...(index > 0
                                                            ? [{ text: 'Move up', onPress: () => moveStep(index, -1) }]
                                                            : []),
                                                        ...(index < combo.length - 1
                                                            ? [{ text: 'Move down', onPress: () => moveStep(index, 1) }]
                                                            : []),
                                                        { text: 'Duplicate', onPress: () => duplicateStep(index) },
                                                        {
                                                            text: 'Remove',
                                                            style: 'destructive',
                                                            onPress: () => setCombo((current) =>
                                                                current.filter((_, step) => step !== index)
                                                            ),
                                                        },
                                                        { text: 'Cancel', style: 'cancel' },
                                                    ]
                                                );
                                            }}
                                            style={[
                                                styles.stepAction,
                                                { backgroundColor: colors.secondaryButton },
                                                draggedStep === index && styles.selectedStepAction,
                                            ]}
                                        >
                                            <Ionicons
                                                name="ellipsis-horizontal"
                                                size={22}
                                                color={colors.text}
                                            />
                                        </TouchableOpacity>
                                    </View>
                                    </DraggableStep>
                                ))}
                            </View>
                        )}

                        <View style={s.row}>
                            <Button
                                title="Undo last"
                                compact
                                secondary
                                disabled={combo.length === 0}
                                onPress={() => setCombo((current) => current.slice(0, -1))}
                            />
                            <Button title="Clear" secondary compact onPress={clear} />
                        </View>

                        <TouchableOpacity
                            accessibilityRole="button"
                            accessibilityLabel={`${saveDetailsOpen ? 'Hide' : 'Show'} save details`}
                            accessibilityState={{ expanded: saveDetailsOpen }}
                            onPress={() => setSaveDetailsOpen((current) => !current)}
                            style={[
                                styles.detailsToggle,
                                { backgroundColor: colors.secondaryButton },
                            ]}
                        >
                            <Text style={[styles.detailsTitle, { color: colors.text }]}>
                                Save details
                            </Text>
                            <Text style={{ color: colors.secondaryText }}>
                                {saveDetailsOpen ? 'Hide −' : name || 'Add a name +'}
                            </Text>
                        </TouchableOpacity>
                        {saveDetailsOpen && (
                            <View style={styles.saveDetails}>
                                <Field label="Name" value={name} onChange={setName} />
                                <Field
                                    label="Tags (comma separated)"
                                    value={tags}
                                    onChange={setTags}
                                    helper="Examples: beginner, pads, southpaw"
                                />
                                <View>
                                    <Label>Difficulty</Label>
                                    <View style={s.row}>
                                        {difficulties.map((item) => (
                                            <ChoiceChip
                                                key={item.value}
                                                title={item.label}
                                                selected={difficulty === item.value}
                                                onPress={() =>
                                                    setDifficulty(
                                                        difficulty === item.value ? '' : item.value
                                                    )
                                                }
                                            />
                                        ))}
                                    </View>
                                    <View>
                                        <Label>Practice stance</Label>
                                        <View style={s.row}>
                                            {['Any', 'Orthodox', 'Southpaw', 'Switch'].map(item => (
                                                <ChoiceChip
                                                    key={item}
                                                    title={item}
                                                    selected={stance === item}
                                                    onPress={() => setStance(item)}
                                                />
                                            ))}
                                        </View>
                                    </View>
                                    <View>
                                        <Label>Tempo</Label>
                                        <View style={s.row}>
                                            {['Technical', 'Flow', 'Fast'].map(item => (
                                                <ChoiceChip
                                                    key={item}
                                                    title={item}
                                                    selected={tempo === item}
                                                    onPress={() => setTempo(item)}
                                                />
                                            ))}
                                        </View>
                                    </View>
                                    <Field
                                        label="Equipment"
                                        value={equipment}
                                        onChange={setEquipment}
                                        helper="Any, pads, bag, shadowboxing, gloves, partner"
                                    />
                                    <View>
                                        <Label>Confidence</Label>
                                        <View style={s.row}>
                                            {[1, 2, 3, 4, 5].map(value => (
                                                <ChoiceChip
                                                    key={value}
                                                    title={String(value)}
                                                    selected={confidence === value}
                                                    onPress={() => setConfidence(value)}
                                                />
                                            ))}
                                        </View>
                                    </View>
                                </View>
                                <Field
                                    label="Notes"
                                    value={notes}
                                    onChange={setNotes}
                                    multiline
                                />
                            </View>
                        )}
                        <Button
                            title={editing ? 'Update combo' : 'Save combo'}
                            disabled={busy}
                            onPress={() => {
                                setSaveDetailsOpen(true);
                                submit();
                            }}
                        />
                        <FormSummary>Draft saved automatically on this device.</FormSummary>
                    </Card>

                    {error !== '' && (
                        <Text accessibilityRole="alert" style={{ color: colors.accentText }}>
                            {error}
                        </Text>
                    )}

                    <Card flat>
                        <FormSection title="Quick add" description="Build faster from saved favorites and recent techniques.">
                        <View style={s.row}>
                          <Button title="Generate realistic combo" secondary compact disabled={busy} onPress={generateRandomCombo} />
                          <Button
                            title={busy ? 'Drafting with AI…' : 'AI testing preview · Generate combo'}
                            secondary
                            compact
                            disabled={busy}
                            onPress={() => void generateAiCombo()}
                          />
                        </View>
                        <Label>Testing preview. Enable AI testing access in Settings. AI uses only active-filter techniques; review before training or saving.</Label>
                        <View style={s.row}>
                            {[3, 4, 5, 6, 8].map(length => (
                                <ChoiceChip
                                    key={length}
                                    title={`${length} steps`}
                                    selected={generatorLength === length}
                                    onPress={() => setGeneratorLength(length)}
                                />
                            ))}
                            <ChoiceChip
                                title="No repeats"
                                selected={avoidRepeats}
                                onPress={() => setAvoidRepeats(current => !current)}
                            />
                        </View>
                        {favoriteTechniques.length > 0 && (
                            <View>
                                <Label>Favorite techniques</Label>
                                <View style={s.row}>
                                    {favoriteTechniques.map((technique) => (
                                        <ChoiceChip
                                            key={technique}
                                            title={technique}
                                            selected={false}
                                            onPress={() => addTechnique(technique)}
                                        />
                                    ))}
                                </View>
                            </View>
                        )}
                        {recentQuickAdd.length > 0 && (
                            <View>
                                <Label>Recently used</Label>
                                <View style={s.row}>
                                    {recentQuickAdd.map((technique) => (
                                        <ChoiceChip
                                            key={technique}
                                            title={technique}
                                            selected={false}
                                            onPress={() => addTechnique(technique)}
                                        />
                                    ))}
                                </View>
                            </View>
                        )}
                        {favoriteTechniques.length === 0 && recentQuickAdd.length === 0 && (
                            <Label>
                                Star techniques in the library to pin them here. Recently added
                                techniques will also appear here.
                            </Label>
                        )}
                        </FormSection>
                    </Card>

                    <Card flat>
                        <FormSection title="Technique library" description="Filter, favorite, and add techniques to the current sequence.">
                        <View style={styles.libraryHeader}>
                            <Button
                                title={addingTechnique ? 'Cancel' : 'Add technique'}
                                secondary={addingTechnique}
                                onPress={() => setAddingTechnique((current) => !current)}
                            />
                        </View>
                        {addingTechnique && (
                            <View style={styles.customTechniqueForm}>
                                <Field
                                    label="Technique name"
                                    value={newTechniqueName}
                                    onChange={setNewTechniqueName}
                                />
                                <Label>Category</Label>
                                <View style={s.row}>
                                    {Object.keys(techniques).map((category) => (
                                        <Button
                                            key={category}
                                            title={category}
                                            secondary={newTechniqueCategory !== category}
                                            accessibilityState={{
                                                selected: newTechniqueCategory === category,
                                            }}
                                            onPress={() => setNewTechniqueCategory(category)}
                                        />
                                    ))}
                                </View>
                                <Label>Disciplines</Label>
                                <View style={s.row}>
                                    {combatStyles.filter((item) => item !== 'All styles').map((item) => (
                                        <Button
                                            key={item}
                                            title={item}
                                            secondary={!newTechniqueStyles.includes(item)}
                                            accessibilityState={{
                                                selected: newTechniqueStyles.includes(item),
                                            }}
                                            onPress={() =>
                                                setNewTechniqueStyles((current) =>
                                                    current.includes(item)
                                                        ? current.filter((value) => value !== item)
                                                        : [...current, item]
                                                )
                                            }
                                        />
                                    ))}
                                </View>
                                <Button
                                    title="Save technique"
                                    disabled={busy}
                                    onPress={submitTechnique}
                                />
                            </View>
                        )}
                        {combo.length > 0 && (
                            <View
                                style={[
                                    styles.sequenceReminder,
                                    {
                                        backgroundColor: colors.input,
                                        borderColor: colors.border,
                                    },
                                ]}
                            >
                                <Text
                                    numberOfLines={2}
                                    style={[styles.sequencePreview, { color: colors.text }]}
                                >
                                    {combo.length} {combo.length === 1 ? 'step' : 'steps'} · {combo.join(' → ')}
                                </Text>
                                <TouchableOpacity
                                    accessibilityRole="button"
                                    accessibilityLabel="Undo last step"
                                    onPress={() => setCombo((current) => current.slice(0, -1))}
                                    style={styles.sequenceUndo}
                                >
                                    <Ionicons
                                        name="arrow-undo-outline"
                                        size={20}
                                        color={colors.accentText}
                                    />
                                </TouchableOpacity>
                            </View>
                        )}
                        <View>
                            <Label>Discipline</Label>
                            <View style={s.row}>
                                {combatStyles.map((item) => (
                                    <ChoiceChip
                                        key={item}
                                        title={item}
                                        selected={style === item}
                                        onPress={() => {
                                            setStyle(item);
                                            setSelectedCategory('All');
                                        }}
                                    />
                                ))}
                            </View>
                        </View>
                        <Field
                            label="Search techniques"
                            value={techniqueSearch}
                            onChange={setTechniqueSearch}
                        />
                        <View style={s.row}>
                            {['All', ...new Set([...Object.keys(techniques), ...customTechniques.map(item => item.category)])].map((category) => (
                                <ChoiceChip
                                    key={category}
                                    title={category}
                                    selected={selectedCategory === category}
                                    onPress={() => setSelectedCategory(category)}
                                />
                            ))}
                        </View>
                        <Label>
                            Showing {groupedTechniques.reduce(
                                (total, group) => total + group.items.length,
                                0
                            )}{' '}
                            techniques
                        </Label>
                        {groupedTechniques.length === 0 ? (
                            <Label>No techniques match your search and style filter.</Label>
                        ) : (
                            groupedTechniques.map(({ category, items }) => (
                                <View key={category} style={styles.category}>
                                    <Text style={[styles.categoryName, { color: colors.text }]}>
                                        {category} · {items.length}
                                    </Text>
                                    <View style={styles.techniqueList}>
                                        {items.map((item) => {
                                            const isFavorite =
                                                favoriteTechniques.includes(item.name);
                                            return (
                                                <View
                                                    key={item.name}
                                                    style={[
                                                        styles.techniqueRow,
                                                        {
                                                            backgroundColor: colors.card,
                                                            borderColor: colors.border,
                                                        },
                                                    ]}
                                                >
                                                    <TouchableOpacity
                                                        accessibilityRole="button"
                                                        accessibilityLabel={`Add ${item.name} to combination`}
                                                        onPress={() => addTechnique(item.name)}
                                                        style={styles.addTechnique}
                                                    >
                                                        <Ionicons
                                                            name="add-circle-outline"
                                                            size={21}
                                                            color={colors.accentText}
                                                        />
                                                        <Text
                                                            numberOfLines={2}
                                                            style={[styles.techniqueName, { color: colors.text }]}
                                                        >
                                                            {item.name}
                                                        </Text>
                                                    </TouchableOpacity>
                                                    <TouchableOpacity
                                                        accessibilityRole="button"
                                                        accessibilityLabel={`${isFavorite ? 'Remove' : 'Add'} ${item.name} ${isFavorite ? 'from' : 'to'} favorite techniques`}
                                                        accessibilityState={{ selected: isFavorite }}
                                                        onPress={() =>
                                                            toggleTechniqueFavorite(item.name)
                                                        }
                                                        style={styles.favoriteAction}
                                                    >
                                                        <Ionicons
                                                            name={isFavorite ? 'star' : 'star-outline'}
                                                            size={20}
                                                            color={isFavorite ? colors.primary : colors.secondaryText}
                                                        />
                                                    </TouchableOpacity>
                                                </View>
                                            );
                                        })}
                                    </View>
                                </View>
                            ))
                        )}
                        </FormSection>
                    </Card>

                        </>
                    ) : (
                        <>
                    {recentlyDeleted && (
                        <Card>
                            <Label>Deleted {recentlyDeleted.name}.</Label>
                            <Button
                                title="Undo delete"
                                secondary
                                disabled={busy}
                                onPress={() => void act(async () => {
                                    await saveCombo(
                                        recentlyDeleted.name,
                                        recentlyDeleted.techniques,
                                        recentlyDeleted.notes,
                                        recentlyDeleted.difficulty,
                                        recentlyDeleted.style
                                    );
                                    setRecentlyDeleted(undefined);
                                })}
                            />
                        </Card>
                    )}
                    {savedCombos.length === 0 ? (
                        <>
                            <View style={styles.savedEmpty}>
                                <Ionicons name="flash-outline" size={34} color={colors.accentText} />
                                <Text style={[styles.savedEmptyTitle, { color: colors.text }]}>
                                    No saved combinations yet
                                </Text>
                                <Text style={[styles.savedEmptyText, { color: colors.secondaryText }]}>
                                    Build a sequence, add a name, and save it here for quick reuse.
                                </Text>
                                <Button title="Build a combo" onPress={() => setActiveTab('build')} />
                            </View>
                        </>
                    ) : (
                        <>
                        <Field
                            label="Search saved combinations"
                            value={savedSearch}
                            onChange={setSavedSearch}
                        />
                        <View style={s.row}>
                            <Button
                                title="All"
                                secondary={savedFilter !== 'all'}
                                accessibilityState={{ selected: savedFilter === 'all' }}
                                onPress={() => setSavedFilter('all')}
                            />
                            <Button
                                title="Favorites"
                                secondary={savedFilter !== 'favorites'}
                                accessibilityState={{ selected: savedFilter === 'favorites' }}
                                onPress={() => setSavedFilter('favorites')}
                            />
                        </View>
                        <View style={s.row}>
                            {combatStyles.map(item => (
                                <Button
                                    key={item}
                                    title={item}
                                    secondary={savedStyle !== item}
                                    accessibilityState={{ selected: savedStyle === item }}
                                    onPress={() => setSavedStyle(item)}
                                />
                            ))}
                        </View>
                        <View style={s.row}>
                            <Button
                                title="Any difficulty"
                                secondary={savedDifficulty !== ''}
                                accessibilityState={{ selected: savedDifficulty === '' }}
                                onPress={() => setSavedDifficulty('')}
                            />
                            {difficulties.map(item => (
                                <Button
                                    key={item.value}
                                    title={item.label}
                                    secondary={savedDifficulty !== item.value}
                                    accessibilityState={{ selected: savedDifficulty === item.value }}
                                    onPress={() => setSavedDifficulty(item.value)}
                                />
                            ))}
                        </View>
                        <View style={s.row}>
                            {([
                                ['newest', 'Newest'],
                                ['name', 'A–Z'],
                                ['length', 'Shortest'],
                                ['used', 'Most used'],
                            ] as const).map(([value, label]) => (
                                <Button
                                    key={value}
                                    title={label}
                                    secondary={savedSort !== value}
                                    accessibilityState={{ selected: savedSort === value }}
                                    onPress={() => setSavedSort(value)}
                                />
                            ))}
                        </View>
                        <Label>
                            {visibleSavedCombos.length} of {savedCombos.length} combinations
                        </Label>
                        {visibleSavedCombos.length === 0 ? (
                            <Label>No saved combinations match your search.</Label>
                        ) : visibleSavedCombos.map((savedCombo) => (
                            <View
                                key={savedCombo.id}
                                style={[
                                    styles.savedCard,
                                    {
                                        borderBottomColor: savedCombo.favourite ? colors.primary : colors.border,
                                    },
                                ]}
                            >
                                <View style={styles.savedHeader}>
                                    <View style={styles.savedTitleWrap}>
                                        <Text style={[styles.savedTitle, { color: colors.text }]}>
                                            {savedCombo.name}
                                        </Text>
                                        <View style={styles.savedMetaRow}>
                                            <Text style={[
                                                styles.savedMeta,
                                                {
                                                    color: colors.accentText,
                                                    backgroundColor: colors.background,
                                                },
                                            ]}>
                                                {savedCombo.style || 'All styles'}
                                            </Text>
                                            {savedCombo.difficulty ? (
                                                <Text style={[
                                                    styles.savedMeta,
                                                    {
                                                        color: colors.secondaryText,
                                                        backgroundColor: colors.background,
                                                    },
                                                ]}>
                                                    {savedCombo.difficulty}
                                                </Text>
                                            ) : null}
                                            <Text style={[
                                                styles.savedMeta,
                                                {
                                                    color: colors.secondaryText,
                                                    backgroundColor: colors.background,
                                                },
                                            ]}>
                                                {savedCombo.techniques.length} steps
                                            </Text>
                                            {savedCombo.tempo ? (
                                                <Text style={[
                                                    styles.savedMeta,
                                                    {
                                                        color: colors.secondaryText,
                                                        backgroundColor: colors.background,
                                                    },
                                                ]}>
                                                    {savedCombo.tempo}
                                                </Text>
                                            ) : null}
                                        </View>
                                    </View>
                                    <TouchableOpacity
                                        accessibilityRole="button"
                                        accessibilityLabel={`${savedCombo.favourite ? 'Unstar' : 'Star'} ${savedCombo.name}`}
                                        accessibilityState={{ selected: Boolean(savedCombo.favourite) }}
                                        disabled={busy}
                                        onPress={() =>
                                            void act(() =>
                                                updateCombo({
                                                    ...savedCombo,
                                                    favourite: savedCombo.favourite ? 0 : 1,
                                                })
                                            )
                                        }
                                        style={styles.savedStar}
                                    >
                                        <Ionicons
                                            name={savedCombo.favourite ? 'star' : 'star-outline'}
                                            size={24}
                                            color={savedCombo.favourite ? colors.primary : colors.secondaryText}
                                        />
                                    </TouchableOpacity>
                                </View>

                                <View style={[styles.savedSequence, { backgroundColor: colors.input }]}>
                                    <Text
                                        numberOfLines={3}
                                        style={[styles.savedSequenceText, { color: colors.text }]}
                                    >
                                        {savedCombo.techniques.join('  →  ')}
                                    </Text>
                                </View>
                                {savedCombo.notes ? (
                                    <View style={{ gap: 4 }}>
                                        <Text
                                            numberOfLines={expandedSavedNotes.has(savedCombo.id) ? undefined : 2}
                                            style={[styles.savedNotes, { color: colors.secondaryText }]}
                                        >
                                            {savedCombo.notes}
                                        </Text>
                                        {savedCombo.notes.length > 90 && (
                                            <TouchableOpacity
                                                accessibilityRole="button"
                                                accessibilityState={{ expanded: expandedSavedNotes.has(savedCombo.id) }}
                                                accessibilityLabel={`${expandedSavedNotes.has(savedCombo.id) ? 'Show less' : 'Read more'} notes for ${savedCombo.name}`}
                                                onPress={() => setExpandedSavedNotes(current => {
                                                    const next = new Set(current);
                                                    if (next.has(savedCombo.id)) next.delete(savedCombo.id);
                                                    else next.add(savedCombo.id);
                                                    return next;
                                                })}
                                            >
                                                <Text style={{ color: colors.accentText, fontWeight: '800', fontSize: 13 }}>
                                                    {expandedSavedNotes.has(savedCombo.id) ? 'Show less' : 'Read more'}
                                                </Text>
                                            </TouchableOpacity>
                                        )}
                                    </View>
                                ) : null}
                                {(savedCombo.tags?.length ?? 0) > 0 && (
                                    <Text style={[styles.savedNotes, { color: colors.secondaryText }]}>
                                        {(savedCombo.tags ?? []).join(' · ')}
                                    </Text>
                                )}
                                <Label>
                                    Used {savedCombo.useCount ?? 0} time{savedCombo.useCount === 1 ? '' : 's'}
                                    {savedCombo.confidence ? ` · Confidence ${savedCombo.confidence}/5` : ''}
                                </Label>

                                <View style={styles.savedActions}>
                                    <TouchableOpacity
                                        accessibilityRole="button"
                                        accessibilityLabel={`Add ${savedCombo.name} to a class`}
                                        onPress={() => {
                                            void markComboUsed(savedCombo.id);
                                            router.push({
                                                pathname: '/classes',
                                                params: { comboId: savedCombo.id },
                                            });
                                        }}
                                        style={[styles.savedSecondaryAction, { backgroundColor: colors.secondaryButton }]}
                                    >
                                        <Ionicons name="add-circle-outline" size={18} color={colors.text} />
                                        <Text style={[styles.savedSecondaryText, { color: colors.text }]}>Add to class</Text>
                                    </TouchableOpacity>
                                    <TouchableOpacity
                                        accessibilityRole="button"
                                        accessibilityLabel={`Start timer for ${savedCombo.name}`}
                                        onPress={() => {
                                            void markComboUsed(savedCombo.id);
                                            router.push({
                                                pathname: '/timer',
                                                params: {
                                                    comboId: savedCombo.id,
                                                    rounds: '3',
                                                    work: '180',
                                                    rest: '60',
                                                },
                                            });
                                        }}
                                        style={[styles.savedSecondaryAction, { backgroundColor: colors.secondaryButton }]}
                                    >
                                        <Ionicons name="stopwatch-outline" size={18} color={colors.text} />
                                        <Text style={[styles.savedSecondaryText, { color: colors.text }]}>Timer</Text>
                                    </TouchableOpacity>
                                    <TouchableOpacity
                                        accessibilityRole="button"
                                        accessibilityLabel={`Speak ${savedCombo.name}`}
                                        accessibilityState={{ busy: speakingComboId === savedCombo.id }}
                                        onPress={() => {
                                            if (speakingComboId === savedCombo.id) {
                                                speechGeneration.current++;
                                                setSpeakingComboId(undefined);
                                                void Speech.stop();
                                            } else {
                                                void announceCombo(savedCombo);
                                            }
                                        }}
                                        style={[styles.savedSecondaryAction, { backgroundColor: colors.secondaryButton }]}
                                    >
                                        <Ionicons
                                            name={speakingComboId === savedCombo.id ? "stop-circle-outline" : "volume-high-outline"}
                                            size={18}
                                            color={colors.text}
                                        />
                                        <Text style={[styles.savedSecondaryText, { color: colors.text }]}>
                                            {speakingComboId === savedCombo.id ? "Stop" : "Speak"}
                                        </Text>
                                    </TouchableOpacity>
                                    <TouchableOpacity
                                        accessibilityRole="button"
                                        accessibilityLabel={`Reuse ${savedCombo.name}`}
                                        onPress={() => {
                                            setEditing(savedCombo);
                                            setName(savedCombo.name);
                                            setCombo([...savedCombo.techniques]);
                                            setNotes(savedCombo.notes ?? '');
                                            setDifficulty(savedCombo.difficulty ?? '');
                                            setTags((savedCombo.tags ?? []).join(', '));
                                            setStance(savedCombo.stance ?? 'Any');
                                            setTempo(savedCombo.tempo ?? 'Technical');
                                            setEquipment(savedCombo.equipment ?? 'Any');
                                            setConfidence(savedCombo.confidence ?? 0);
                                            setStyle(
                                                combatStyles.find(
                                                    (item) => item === savedCombo.style
                                                ) ?? 'All styles'
                                            );
                                            setError('');
                                            setActiveTab('build');
                                            setSaveDetailsOpen(true);
                                        }}
                                        style={[styles.savedPrimaryAction, { backgroundColor: colors.primary }]}
                                    >
                                        <Ionicons name="copy-outline" size={18} color="#FFFFFF" />
                                        <Text style={styles.savedPrimaryText}>Reuse</Text>
                                    </TouchableOpacity>
                                    <TouchableOpacity
                                        accessibilityRole="button"
                                        accessibilityLabel={`Delete ${savedCombo.name}`}
                                        disabled={busy}
                                        onPress={() =>
                                            Alert.alert(
                                                'Delete combination?',
                                                `Are you sure you want to delete "${savedCombo.name}"?`,
                                                [
                                                    { text: 'Cancel', style: 'cancel' },
                                                    {
                                                        text: 'Delete',
                                                        style: 'destructive',
                                                        onPress: () =>
                                                            void act(async () => {
                                                                await deleteCombo(savedCombo.id);
                                                                setRecentlyDeleted(savedCombo);
                                                                showFeedback({
                                                                    message: `${savedCombo.name} deleted.`,
                                                                    tone: 'neutral',
                                                                    actionLabel: 'Undo',
                                                                    onAction: async () => {
                                                                        await saveCombo(
                                                                            savedCombo.name,
                                                                            savedCombo.techniques,
                                                                            savedCombo.notes,
                                                                            savedCombo.difficulty,
                                                                            savedCombo.style,
                                                                            {
                                                                                tags: savedCombo.tags,
                                                                                stance: savedCombo.stance,
                                                                                tempo: savedCombo.tempo,
                                                                                equipment: savedCombo.equipment,
                                                                                confidence: savedCombo.confidence,
                                                                            }
                                                                        );
                                                                        setRecentlyDeleted(undefined);
                                                                        await refresh();
                                                                    },
                                                                });
                                                                if (editing?.id === savedCombo.id) {
                                                                    clear(true);
                                                                }
                                                            }),
                                                    },
                                                ]
                                            )
                                        }
                                        style={[styles.savedDelete, { backgroundColor: colors.secondaryButton }]}
                                    >
                                        <Ionicons name="trash-outline" size={20} color={colors.text} />
                                    </TouchableOpacity>
                                </View>
                            </View>
                        ))}
                        </>
                    )}
                        </>
                    )}
                </>
            )}
        </Page>
    );
}

const styles = StyleSheet.create({
    tabs: {
        flexDirection: 'row',
        gap: 8,
    },
    tab: {
        flex: 1,
        minHeight: 46,
        borderRadius: 10,
        alignItems: 'center',
        justifyContent: 'center',
    },
    tabText: {
        fontSize: 15,
        fontWeight: '800',
    },
    steps: { gap: 8 },
    stepRow: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 6,
        padding: 8,
        borderWidth: 1,
        borderRadius: 8,
    },
    stepNumber: {
        width: 24,
        textAlign: 'center',
        fontWeight: 'bold',
    },
    stepName: { flex: 1, fontSize: 15 },
    stepAction: {
        width: 44,
        height: 44,
        borderRadius: 7,
        alignItems: 'center',
        justifyContent: 'center',
    },
    removeAction: {
        width: 44,
        minHeight: 44,
        borderRadius: 7,
        alignItems: 'center',
        justifyContent: 'center',
    },
    disabledAction: { opacity: 0.4 },
    selectedStepAction: {
        borderWidth: 2,
        borderColor: '#F59E0B',
    },
    detailsToggle: {
        minHeight: 48,
        borderRadius: 8,
        paddingHorizontal: 12,
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
    },
    detailsTitle: {
        fontSize: 15,
        fontWeight: '800',
    },
    saveDetails: { gap: 10 },
    category: { gap: 8 },
    categoryName: { fontSize: 16, fontWeight: 'bold' },
    libraryHeader: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        gap: 12,
    },
    customTechniqueForm: {
        gap: 12,
        paddingBottom: 8,
    },
    sequenceReminder: {
        minHeight: 52,
        borderWidth: 1,
        borderRadius: 9,
        paddingLeft: 12,
        flexDirection: 'row',
        alignItems: 'center',
    },
    sequencePreview: { flex: 1, fontSize: 14, lineHeight: 20 },
    sequenceUndo: {
        width: 48,
        height: 48,
        alignItems: 'center',
        justifyContent: 'center',
    },
    techniqueList: {
        flexDirection: 'row',
        flexWrap: 'wrap',
        gap: 6,
    },
    techniqueRow: {
        width: '49%',
        minHeight: 48,
        flexDirection: 'row',
        alignItems: 'center',
        borderWidth: 1,
        borderRadius: 8,
    },
    addTechnique: {
        flex: 1,
        minHeight: 48,
        flexDirection: 'row',
        gap: 6,
        alignItems: 'center',
        justifyContent: 'center',
        paddingHorizontal: 8,
    },
    techniqueName: { flex: 1, fontSize: 14, fontWeight: '600' },
    favoriteAction: {
        width: 40,
        minHeight: 48,
        alignItems: 'center',
        justifyContent: 'center',
    },
    savedEmpty: {
        alignItems: 'center',
        gap: 10,
        paddingVertical: 18,
    },
    savedEmptyTitle: { fontSize: 18, fontWeight: '900' },
    savedEmptyText: { fontSize: 14, lineHeight: 20, textAlign: 'center' },
    savedCard: {
        borderBottomWidth: StyleSheet.hairlineWidth,
        paddingVertical: 16,
        gap: 12,
    },
    savedHeader: { flexDirection: 'row', alignItems: 'flex-start', gap: 10 },
    savedTitleWrap: { flex: 1, gap: 8 },
    savedTitle: { fontSize: 20, lineHeight: 25, fontWeight: '900' },
    savedMetaRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
    savedMeta: {
        borderRadius: 999,
        paddingHorizontal: 9,
        paddingVertical: 4,
        fontSize: 11,
        fontWeight: '700',
        overflow: 'hidden',
    },
    savedStar: {
        width: 48,
        height: 48,
        alignItems: 'center',
        justifyContent: 'center',
    },
    savedSequence: { borderRadius: 10, padding: 12 },
    savedSequenceText: { fontSize: 15, lineHeight: 22, fontWeight: '700' },
    savedNotes: { fontSize: 14, lineHeight: 20, fontStyle: 'italic' },
    savedActions: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
    savedPrimaryAction: {
        flexGrow: 1,
        flexBasis: 112,
        minHeight: 48,
        borderRadius: 10,
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'center',
        gap: 8,
    },
    savedSecondaryAction: {
        flexGrow: 1,
        flexBasis: 112,
        minHeight: 48,
        borderRadius: 10,
        paddingHorizontal: 12,
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'center',
        gap: 6,
    },
    savedSecondaryText: { fontSize: 13, fontWeight: '800' },
    savedPrimaryText: { color: '#FFFFFF', fontSize: 15, fontWeight: '800' },
    savedDelete: {
        width: 52,
        minHeight: 48,
        borderRadius: 10,
        alignItems: 'center',
        justifyContent: 'center',
    },
});
